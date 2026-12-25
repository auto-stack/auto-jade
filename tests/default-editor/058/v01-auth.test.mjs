// PLAN-058 V-01 / AC-01 — authorization precedes content access, and the
// result surface for an authorized miss equals that for an unauthorized hit.
//
// Real path: the generated Rust HTTP backend on isolated A/B copies of the
// 14-page sample workspace, with a truly revocable trusted policy file.
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0 } from './lib/recorder.mjs'
import { launchCase, policyFor, grant, cap, lookup, OPS } from './lib/service.mjs'

const r = recorder('058-v01-auth')
const start = t0()
const h = await launchCase('v01-auth')
const V = 'quick-lookup.knowledge/1'
const shape = (x) => ({
  version: x?.version,
  status: x?.status,
  source: x?.source,
  truncated: x?.truncated,
  items: x?.items,
  grant_epoch: x?.grant_epoch,
})

try {
  // Two applications under the same user, each allowed a different page in A.
  const base = policyFor(h.A, h.B, [
    grant('cred-nest-a', 'alice', 'app-a', 'lib-A', ['wiki/子目录/嵌套页.ad']),
    grant('cred-welcome-a', 'alice', 'app-b', 'lib-A', ['wiki/欢迎.ad']),
    grant('cred-welcome-b', 'alice', 'app-b', 'lib-B', ['wiki/欢迎.ad']),
    grant('cred-empty', 'alice', 'app-empty', 'lib-A', []),
  ])
  h.writePolicy(base)

  const health = await h.post('/api/knowledge-provider/1/health', {})
  r.eq(health.http, 200, 'health: HTTP 200 without a credential')
  r.eq(health.json?.status, 'ok', 'health: status ok')
  r.eq(health.json?.interface, 'quick-lookup.knowledge-provider/1', 'health: exact interface marker')
  r.eq(Object.keys(health.json ?? {}).sort().join(','), 'interface,status', 'health: body has only the marker fields')

  const c0 = await cap(h, 'cred-nest-a')
  r.eq(c0.http, 200, 'capabilities: authorized HTTP 200')
  r.eq(c0.json?.status, 'ok', 'capabilities: authorized source')
  r.eq(c0.json?.version, V, 'capabilities: exact negotiated version')
  r.eq(c0.json?.source_ids?.join(','), 'autojade', 'capabilities: only the granted source is named')
  r.check(typeof c0.json?.grant_epoch === 'string' && c0.json.grant_epoch.length > 0, 'capabilities: non-empty opaque grant epoch')
  r.check(c0.json?.grant_epoch?.length <= 4096, 'capabilities: epoch fits the opaque token bound')
  r.eq(Object.keys(c0.json ?? {}).sort().join(','), 'grant_epoch,source_ids,status,version', 'capabilities: no library/doc/count fields')
  r.check(!JSON.stringify(c0.json).includes('lib-A') && !JSON.stringify(c0.json).includes('嵌套页'), 'capabilities: library and document names are not disclosed')
  const epoch0 = c0.json.grant_epoch
  const c0again = await cap(h, 'cred-nest-a')
  r.eq(c0again.json?.grant_epoch, epoch0, 'capabilities: epoch is stable across identical reads')

  const allowed = await lookup(h, 'cred-nest-a', '深度导航', 'r-auth-1')
  r.eq(allowed.http, 200, 'lookup: authorized HTTP 200')
  r.eq(allowed.json?.status, 'ok', 'lookup: authorized document is searchable')
  r.eq(allowed.json?.request_id, 'r-auth-1', 'lookup: request id is echoed')
  r.eq(allowed.json?.source, 'autojade', 'lookup: source is autojade')
  r.eq(allowed.json?.grant_epoch, epoch0, 'lookup: epoch equals capabilities')
  r.eq(allowed.json?.truncated, false, 'lookup: single authorized hit is not truncated')
  r.eq(allowed.json?.items?.length, 1, 'lookup: exactly one authorized page hit')
  r.eq(allowed.json?.items?.[0]?.title, '嵌套页', 'lookup: title is the authorized page stem')
  r.check(allowed.json?.items?.[0]?.snippet?.includes('深度导航'), 'lookup: snippet contains the query')
  r.eq(allowed.json?.items?.[0]?.source?.source_id, 'autojade', 'lookup: source reference names the source')
  for (const k of ['resource_id', 'resource_version', 'locator']) {
    r.check(typeof allowed.json?.items?.[0]?.source?.[k] === 'string' && allowed.json.items[0].source[k].length > 0, `lookup: ${k} is non-empty`)
  }
  r.check(!JSON.stringify(allowed.json).includes(h.A), 'lookup: absolute library root never appears')
  const originalNestedResource = allowed.json.items[0].source.resource_id

  // The other app may only welcome.ad: the target in 嵌套页 is indistinguishable
  // from a word that exists nowhere.
  const deniedHit = await lookup(h, 'cred-welcome-a', '深度导航', 'r-auth-2')
  const absentWord = await lookup(h, 'cred-welcome-a', '绝对不存在的检索词', 'r-auth-2')
  r.eq(deniedHit.json?.status, 'not_found', 'denied page: report is an ordinary miss')
  r.eq(JSON.stringify(shape(deniedHit.json)), JSON.stringify(shape(absentWord.json)), 'denied page and nonexistent word are observationally identical')
  r.eq(deniedHit.json?.items?.length, 0, 'denied page: no fragment')
  r.eq(deniedHit.json?.truncated, false, 'denied page: no truncation signal')

  // B has a same-path page, but the A-only grant cannot reach it. The B grant
  // can only reach 欢迎, not 嵌套页.
  const deniedB = await lookup(h, 'cred-welcome-b', '深度导航', 'r-auth-b')
  r.eq(deniedB.json?.status, 'not_found', 'library boundary: B misses when only B welcome is granted')
  r.eq(deniedB.json?.items?.length, 0, 'library boundary: no B hit leaks into A')

  // Self-asserted identity/authority/path fields are ignored; only the
  // credential-selected policy entry matters.
  const selfClaim = await lookup(h, 'cred-welcome-a', '深度导航', 'r-self', {
    principal: 'alice', application: 'app-a', library: 'lib-A',
    path: 'wiki/子目录/嵌套页.ad', permissions: ['knowledge_lookup'],
  })
  r.eq(selfClaim.json?.status, 'not_found', 'self-asserted principal/app/path cannot widen the grant')
  r.eq(selfClaim.json?.items?.length, 0, 'self-asserted fields yield zero fragments')

  const noCred = await lookup(h, '', '深度导航', 'r-none')
  r.eq(noCred.json?.status, 'unauthorized', 'missing credential: unauthorized')
  r.eq(noCred.json?.items?.length, 0, 'missing credential: zero results')
  const badCred = await lookup(h, 'not-in-policy', '深度导航', 'r-bad')
  r.eq(badCred.json?.status, 'unauthorized', 'unknown credential: unauthorized')
  r.eq(badCred.json?.items?.length, 0, 'unknown credential: zero results')
  r.eq(badCred.json?.truncated, false, 'unknown credential: not truncated')
  const emptyGrant = await cap(h, 'cred-empty')
  r.eq(emptyGrant.json?.status, 'unauthorized', 'empty document grant is denied')
  r.eq(emptyGrant.json?.source_ids?.length, 0, 'empty document grant names no sources')
  const emptyLookup = await lookup(h, 'cred-empty', '深度导航', 'r-empty')
  r.eq(emptyLookup.json?.status, 'unauthorized', 'empty document grant cannot look up')

  const badVersion = await cap(h, 'cred-nest-a', 'quick-lookup.knowledge/999')
  r.eq(badVersion.json?.status, 'version_mismatch', 'capabilities: wrong version rejected')
  r.eq(badVersion.json?.source_ids?.length, 0, 'capabilities: wrong version names no source')
  const badLookupVersion = await h.provider('lookup', {
    cred: 'cred-nest-a', version: 'quick-lookup.knowledge/0', request_id: 'r-v', source: 'autojade', text: '深度导航',
  })
  r.eq(badLookupVersion.json?.status, 'version_mismatch', 'lookup: wrong version rejected before content')
  r.eq(badLookupVersion.json?.items?.length, 0, 'lookup: wrong version returns zero results')

  // Ten unauthorized hits sort before the authorized hit. None may take a
  // result slot or change the truncation signal.
  fs.mkdirSync(path.join(h.A, 'wiki'), { recursive: true })
  for (let i = 0; i < 10; i++) {
    fs.writeFileSync(path.join(h.A, 'wiki', `00-secret-${String(i).padStart(2, '0')}.ad`), `# 未授权\n秘密命中\n`)
  }
  fs.writeFileSync(path.join(h.A, 'wiki', 'zz-allowed.ad'), '# 获准\n秘密命中\n')
  const withSecret = policyFor(h.A, h.B, [
    ...base.grants,
    grant('cred-secret', 'alice', 'app-secret', 'lib-A', ['wiki/zz-allowed.ad']),
  ])
  h.writePolicy(withSecret)
  const secretLookup = await lookup(h, 'cred-secret', '秘密命中', 'r-secret')
  r.eq(secretLookup.json?.status, 'ok', 'unauthorized prefix pages do not starve the authorized hit')
  r.eq(secretLookup.json?.items?.length, 1, 'only the authorized page occupies a result slot')
  r.eq(secretLookup.json?.items?.[0]?.title, 'zz-allowed', 'authorized page is the only result')
  r.eq(secretLookup.json?.truncated, false, 'unauthorized pages do not set truncated')

  // Revoke only the lookup operation. Capability remains, but epoch advances
  // and lookup is immediately refused without a restart.
  const capBeforeRevoke = await cap(h, 'cred-nest-a')
  const revokeLookup = structuredClone(withSecret)
  revokeLookup.grants.find((g) => g.cred === 'cred-nest-a').operations = OPS.filter((o) => o !== 'knowledge_lookup')
  h.writePolicy(revokeLookup)
  const capAfterRevoke = await cap(h, 'cred-nest-a')
  r.eq(capAfterRevoke.json?.status, 'ok', 'operation-level revoke leaves capability available')
  r.check(capAfterRevoke.json?.grant_epoch !== capBeforeRevoke.json?.grant_epoch, 'operation revoke advances the grant epoch')
  const revokedLookup = await lookup(h, 'cred-nest-a', '深度导航', 'r-revoked')
  r.eq(revokedLookup.json?.status, 'unauthorized', 'operation revoke denies lookup immediately')
  r.eq(revokedLookup.json?.items?.length, 0, 'revoked lookup returns zero items')

  // Restoring the operation is a new grant, not a revival of the old epoch.
  h.writePolicy(withSecret)
  const capRegrant = await cap(h, 'cred-nest-a')
  r.eq(capRegrant.json?.status, 'ok', 'restored lookup operation is authorized again')
  r.check(capRegrant.json?.grant_epoch !== epoch0 && capRegrant.json?.grant_epoch !== capAfterRevoke.json?.grant_epoch, 're-grant produces a fresh epoch, never the old one')

  // Removing all operations denies both operations.
  const noOps = structuredClone(withSecret)
  noOps.grants.find((g) => g.cred === 'cred-nest-a').operations = []
  h.writePolicy(noOps)
  r.eq((await cap(h, 'cred-nest-a')).json?.status, 'unauthorized', 'no operations: capabilities deny')
  r.eq((await lookup(h, 'cred-nest-a', '深度导航', 'r-no-op')).json?.status, 'unauthorized', 'no operations: lookup deny')

  // Switching the same credential's library binding changes authorization
  // identity even though the document bytes are identical.
  const cross = policyFor(h.A, h.B, [grant('cred-cross', 'alice', 'app-a', 'lib-A', ['wiki/子目录/嵌套页.ad'])])
  h.writePolicy(cross)
  const beforeSwitch = await lookup(h, 'cred-cross', '深度导航', 'r-cross-a')
  r.eq(beforeSwitch.json?.status, 'ok', 'library A binding is searchable')
  const beforeSwitchId = beforeSwitch.json.items[0].source.resource_id
  r.eq(beforeSwitchId, originalNestedResource, 'same principal/app/library/instance keeps the same opaque document id')
  const afterSwitchPolicy = policyFor(h.A, h.B, [grant('cred-cross', 'alice', 'app-a', 'lib-B', ['wiki/子目录/嵌套页.ad'])])
  h.writePolicy(afterSwitchPolicy)
  const afterSwitch = await lookup(h, 'cred-cross', '深度导航', 'r-cross-b')
  r.eq(afterSwitch.json?.status, 'ok', 'library B binding is searchable')
  r.check(afterSwitch.json?.items?.[0]?.source?.resource_id !== beforeSwitchId, 'library switch changes the document reference identity')
  r.check(afterSwitch.json?.grant_epoch !== beforeSwitch.json?.grant_epoch, 'library switch changes the grant epoch')

  const finalCap = await cap(h, 'cred-cross')
  r.eq(finalCap.json?.status, 'ok', 'final capability read answers')
  r.eq(finalCap.json?.source_ids?.join(','), 'autojade', 'final capability has exactly one source')
} finally {
  await h.stop()
}
r.finish({ wallMs: Math.round(t0() - start) })
