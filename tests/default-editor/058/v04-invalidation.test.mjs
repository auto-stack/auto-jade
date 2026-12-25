// PLAN-058 V-04 (provider side) / AC-03 — old references lose validity after
// policy changes, document edits, deletion, same-path recreation, and
// re-grant. A valid-looking reference must never yield a positive receipt
// until the independent window host confirms real visibility.
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0 } from './lib/recorder.mjs'
import { launchCase, policyFor, grant, cap, lookup, reveal, OPS } from './lib/service.mjs'

const r = recorder('058-v04-invalidation')
const start = t0()
const h = await launchCase('v04-invalidation')

try {
  const base = policyFor(h.A, h.B, [
    grant('cred-inv', 'alice', 'app-inv', 'lib-A', ['wiki/欢迎.ad', 'wiki/子目录/嵌套页.ad']),
    grant('cred-other', 'alice', 'app-other', 'lib-A', ['wiki/欢迎.ad']),
  ])
  h.writePolicy(base)
  const c0 = await cap(h, 'cred-inv')
  r.eq(c0.json?.status, 'ok', 'baseline capabilities ok')
  const epoch0 = c0.json.grant_epoch
  const first = await lookup(h, 'cred-inv', '深度导航', 'r-first')
  r.eq(first.json?.status, 'ok', 'baseline lookup ok')
  const ref = first.json.items[0]
  const source = ref.source
  const target = path.join(h.A, 'wiki', '子目录', '嵌套页.ad')
  const originalBytes = fs.readFileSync(target)
  const originalId = source.resource_id
  const originalVersion = source.resource_version

  // Valid structural reference: the provider resolves it, but without a
  // window acknowledgement it must not return status ok or visible:true.
  const noWindow = await reveal(h, 'cred-inv', 'r-no-window', epoch0, ref)
  r.eq(noWindow.http, 200, 'reveal: missing window host still returns a JSON response')
  r.check(noWindow.json?.status !== 'ok', 'reveal: cannot claim success without a real visible receipt')
  r.eq(noWindow.json?.receipt?.visible, false, 'reveal: visible is false when no host confirmed')
  r.eq(noWindow.json?.receipt?.item_id, '', 'reveal: unconfirmed response carries no receipt item')

  const malformed = [
    [{ item_id: '', source }, 'invalid_input', 'empty item id'],
    [{ item_id: ref.item_id, source: { ...source, source_id: 'en-zh' } }, 'invalid_input', 'wrong reference source id'],
    [{}, 'invalid_input', 'missing reference fields'],
  ]
  for (const [badRef, want, label] of malformed) {
    const res = await h.provider('reveal', {
      cred: 'cred-inv', version: 'quick-lookup.knowledge/1', request_id: 'r-malformed',
      grant_epoch: epoch0, source: 'autojade', reference: badRef,
    })
    r.eq(res.json?.status, want, `reveal malformed reference (${label})`)
    r.eq(res.json?.receipt?.visible, false, `reveal malformed reference (${label}) has no visible receipt`)
  }

  const tampered = [
    [{ ...source, locator: source.locator.replace('|77|89|', '|77|90|') }, 'range changed', 'stale_reference'],
    [{ ...source, resource_version: source.resource_version.replace(/:115$/, ':116') }, 'revision changed', 'stale_reference'],
    [{ ...source, resource_id: source.resource_id + 'x' }, 'instance id changed', 'stale_reference'],
  ]
  for (const [badSource, label, want] of tampered) {
    const res = await h.provider('reveal', {
      cred: 'cred-inv', version: 'quick-lookup.knowledge/1', request_id: 'r-tamper',
      grant_epoch: epoch0, source: 'autojade', reference: { item_id: ref.item_id, source: badSource },
    })
    r.eq(res.json?.status, want, `tampered citation (${label}) is stale`)
    r.eq(res.json?.receipt?.visible, false, `tampered citation (${label}) never gets a receipt`)
  }
  const wrongItem = await reveal(h, 'cred-inv', 'r-item', epoch0, { ...ref, item_id: ref.item_id + 'x' })
  r.eq(wrongItem.json?.status, 'stale_reference', 'changed item id is stale')
  const wrongSubject = await reveal(h, 'cred-other', 'r-subject', epoch0, ref)
  r.eq(['stale_reference', 'unauthorized'].includes(wrongSubject.json?.status), true, 'another app/subject cannot consume this citation')
  r.eq(wrongSubject.json?.receipt?.visible, false, 'another subject gets no visible receipt')
  const badCred = await reveal(h, 'not-a-credential', 'r-cred', epoch0, ref)
  r.eq(badCred.json?.status, 'unauthorized', 'unknown credential is unauthorized before revealing target')
  const badVersion = await h.provider('reveal', {
    cred: 'cred-inv', version: 'quick-lookup.knowledge/0', request_id: 'r-ver', grant_epoch: epoch0, source: 'autojade', reference: { item_id: ref.item_id, source },
  })
  r.eq(badVersion.json?.status, 'version_mismatch', 'reveal wrong version rejected')

  // A content edit changes the saved revision and the instance-backed id.
  fs.writeFileSync(target, Buffer.concat([originalBytes, Buffer.from('\n新增一行\n')]))
  const edited = await lookup(h, 'cred-inv', '深度导航', 'r-after-edit')
  r.eq(edited.json?.status, 'ok', 'edited page is still searchable with a fresh query')
  r.eq(edited.json?.grant_epoch, epoch0, 'content edit alone does not change the authorization epoch')
  r.check(edited.json?.items?.[0]?.source?.resource_version !== originalVersion, 'edit yields a different saved revision')
  r.check(edited.json?.items?.[0]?.source?.resource_id !== originalId, 'edit yields a different document instance id')
  const staleAfterEdit = await reveal(h, 'cred-inv', 'r-old-after-edit', epoch0, ref)
  r.eq(staleAfterEdit.json?.status, 'stale_reference', 'old revision citation is stale after edit')
  r.eq(staleAfterEdit.json?.receipt?.visible, false, 'stale edited reference gets no receipt')

  // Delete: old ref is stale, fresh lookup reports an ordinary miss.
  fs.rmSync(target)
  r.eq((await lookup(h, 'cred-inv', '深度导航', 'r-after-del')).json?.status, 'not_found', 'deleted page is not found')
  r.eq((await reveal(h, 'cred-inv', 'r-old-after-del', epoch0, ref)).json?.status, 'stale_reference', 'old citation is stale after deletion')

  // Same path and exactly the same bytes are a new instance when rebuilt.
  fs.writeFileSync(target, originalBytes)
  const origMtime = fs.statSync(target).mtimeMs
  fs.utimesSync(target, new Date(origMtime + 4000), new Date(origMtime + 4000))
  const rebuilt = await lookup(h, 'cred-inv', '深度导航', 'r-after-rebuild')
  r.eq(rebuilt.json?.status, 'ok', 'recreated same-content page is searchable by a new query')
  r.eq(rebuilt.json?.items?.[0]?.source?.resource_version, originalVersion, 'same bytes keep the same content revision value')
  r.check(rebuilt.json?.items?.[0]?.source?.resource_id !== originalId, 'same-path same-content rebuild gets a different instance id')
  r.eq((await reveal(h, 'cred-inv', 'r-old-after-rebuild', epoch0, ref)).json?.status, 'stale_reference', 'old citation cannot aliase the rebuilt page')

  // Narrowing the document grant invalidates the old epoch; an old page now
  // behaves exactly like an absent word, and the old reference cannot open it.
  const narrowed = structuredClone(base)
  narrowed.grants.find((g) => g.cred === 'cred-inv').documents = ['wiki/欢迎.ad']
  h.writePolicy(narrowed)
  const c1 = await cap(h, 'cred-inv')
  r.check(c1.json?.grant_epoch !== epoch0, 'document-scope revoke advances the epoch')
  const afterNarrow = await lookup(h, 'cred-inv', '深度导航', 'r-narrow')
  const afterNarrowAbsent = await lookup(h, 'cred-inv', '根本不存在的另一词', 'r-narrow')
  r.eq(afterNarrow.json?.status, 'not_found', 'revoked document hit behaves as miss')
  r.eq(JSON.stringify(afterNarrow.json.items), JSON.stringify(afterNarrowAbsent.json.items), 'revoked fragment is not disclosed')
  r.eq((await reveal(h, 'cred-inv', 'r-old-after-narrow', epoch0, ref)).json?.status, 'stale_reference', 'old epoch citation is stale after document revoke')

  // Restore byte-identical policy: this is a new grant, not resurrection of
  // the old epoch. Old refs remain invalid even when the current epoch is
  // supplied.
  h.writePolicy(base)
  const c2 = await cap(h, 'cred-inv')
  r.eq(c2.json?.status, 'ok', 'restoring the policy reauthorizes capabilities')
  r.check(c2.json?.grant_epoch !== epoch0 && c2.json?.grant_epoch !== c1.json?.grant_epoch, 're-grant yields a new epoch distinct from both prior epochs')
  const oldEpochReplay = await reveal(h, 'cred-inv', 'r-old-epoch', epoch0, ref)
  r.eq(oldEpochReplay.json?.status, 'stale_reference', 'old-epoch citation remains stale after re-grant')
  const newEpochOldRef = await reveal(h, 'cred-inv', 'r-new-epoch-old-ref', c2.json.grant_epoch, ref)
  r.eq(newEpochOldRef.json?.status, 'stale_reference', 're-grant plus new epoch cannot validate the old citation')
  r.eq(newEpochOldRef.json?.receipt?.visible, false, 'replayed citation gets no visible receipt')
  const freshAfterRegrant = await lookup(h, 'cred-inv', '深度导航', 'r-fresh-regrant')
  r.eq(freshAfterRegrant.json?.status, 'ok', 'explicit re-query after re-grant succeeds')
  r.eq(freshAfterRegrant.json?.grant_epoch, c2.json.grant_epoch, 'fresh query belongs to the new epoch')
  r.check(freshAfterRegrant.json?.items?.[0]?.source?.resource_id !== originalId, 'fresh query after rebuild refers to the new document instance')

  // Grant-subject change also advances the epoch.
  const principalChanged = structuredClone(base)
  principalChanged.grants.find((g) => g.cred === 'cred-inv').principal = 'bob'
  h.writePolicy(principalChanged)
  const c3 = await cap(h, 'cred-inv')
  r.check(c3.json?.grant_epoch !== c2.json?.grant_epoch, 'principal change advances the grant epoch')

  // All operations removed: provider refuses with no content or reference.
  const allOpsRemoved = structuredClone(principalChanged)
  allOpsRemoved.grants.find((g) => g.cred === 'cred-inv').operations = []
  h.writePolicy(allOpsRemoved)
  r.eq((await cap(h, 'cred-inv')).json?.status, 'unauthorized', 'all operations revoked: capabilities unauthorized')
  r.eq((await lookup(h, 'cred-inv', '深度导航', 'r-final')).json?.status, 'unauthorized', 'all operations revoked: lookup unauthorized')
  r.eq((await reveal(h, 'cred-inv', 'r-final', c3.json.grant_epoch, freshAfterRegrant.json.items[0])).json?.status, 'unauthorized', 'all operations revoked: reveal unauthorized')
} finally {
  await h.stop()
}
r.finish({ wallMs: Math.round(t0() - start) })
