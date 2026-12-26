#!/usr/bin/env node
// PLAN-074 standalone verification suite for jade.ref-intake/1.
// Uses the pre-built generated Rust backend binary (never builds inside tests).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..', '..', '..')
const RUNTIME = path.join(HERE, '.runtime')
const VER = 'jade.ref-intake/1'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function findBackend() {
  if (process.env.JADE_BACK_BIN && fs.existsSync(process.env.JADE_BACK_BIN)) {
    return process.env.JADE_BACK_BIN
  }
  const ws = path.join(REPO, 'rust-workspace')
  const dirs = fs.readdirSync(ws, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.endsWith('-back'))
    .map((d) => {
      const exe = path.join(ws, d.name, 'bin', 'debug', `${d.name}.exe`)
      try {
        return { exe, mtime: fs.statSync(exe).mtimeMs }
      } catch {
        return null
      }
    })
    .filter(Boolean)
    .sort((a, b) => b.mtime - a.mtime)
  if (!dirs[0]) {
    throw new Error('prepared auto-jade backend binary missing; run prepare-backend.mjs first')
  }
  return dirs[0].exe
}

async function freePort() {
  return await new Promise((resolve, reject) => {
    const s = net.createServer()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port
      s.close(() => resolve(p))
    })
  })
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERT FAIL: ${msg}`)
}

async function postJson(base, route, body = {}) {
  const res = await fetch(`${base}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  try {
    return { status: res.status, json: JSON.parse(text) }
  } catch {
    return { status: res.status, text }
  }
}

async function getText(base, route) {
  const res = await fetch(`${base}${route}`)
  return { status: res.status, text: await res.text() }
}

function writePolicy(policyPath, policyObj) {
  fs.writeFileSync(policyPath, JSON.stringify(policyObj, null, 2), 'utf8')
}

async function startServer(bin, wsRoot, policyPath) {
  const port = await freePort()
  const base = `http://127.0.0.1:${port}`
  const child = spawn(bin, [], {
    cwd: wsRoot,
    env: {
      ...process.env,
      AUTO_HTTP_PORT: String(port),
      AUTO_HTTP_BASE: base,
      AUTO_JADE_WORKSPACE: wsRoot,
      AUTO_JADE_REF_INTAKE_POLICY: policyPath,
    },
    stdio: 'ignore',
    windowsHide: true,
  })
  const deadline = Date.now() + 10000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`jade exited early with code ${child.exitCode}`)
    try {
      const r = await postJson(base, '/api/ref-intake/1/health', {})
      if (r.status === 200 && r.json?.status === 'ok') {
        return { port, base, child }
      }
    } catch {}
    await sleep(60)
  }
  child.kill('SIGKILL')
  throw new Error('jade health timeout')
}

function stopServer(srv) {
  if (!srv || !srv.child || srv.child.exitCode !== null) return
  try { srv.child.kill('SIGKILL') } catch {}
}

async function runCase(name, fn) {
  const t0 = Date.now()
  let assertions = 0
  const check = (cond, msg) => {
    assertions++
    assert(cond, `${name}: ${msg}`)
  }
  await fn(check)
  const wallMs = Date.now() - t0
  console.log(`PASS ${name} (${assertions} assertions, ${wallMs} ms)`)
  assert(wallMs <= 10000, `${name} exceeded 10s budget: ${wallMs}ms`)
  return { case: name, ok: true, assertions, wallMs }
}

function basePolicy(wsA, wsB, credA, credB) {
  return {
    libraries: [
      { id: 'lib-a', root: wsA.replace(/\\/g, '/') },
      { id: 'lib-b', root: wsB.replace(/\\/g, '/') },
    ],
    grants: [
      {
        cred: credA,
        principal: 'reader-user-a',
        application: 'auto-reader',
        library: 'lib-a',
        operations: ['ref_authorize', 'ref_receive', 'ref_receipt', 'ref_revoke'],
        book_scopes: ['book:b-101'],
      },
      {
        cred: credB,
        principal: 'reader-user-b',
        application: 'auto-reader',
        library: 'lib-b',
        operations: ['ref_authorize', 'ref_receive', 'ref_receipt', 'ref_revoke'],
        book_scopes: ['book:b-202'],
      },
    ],
  }
}

function sampleRef(overrides = {}) {
  return {
    note_id: 'n-42',
    book_id: 'b-101',
    source_hash: 'sha256:abc123',
    title: '山雨记',
    author: '林微',
    quote: '山雨欲来风满楼',
    chapter: 1,
    para_idx: 2,
    occurrence: 1,
    locator: 'epubcfi(/6/2!/4/2/1:0)',
    cite_ref_id: 'cite-001',
    source_state: 'linked',
    ...overrides,
  }
}

const bin = findBackend()
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(RUNTIME, { recursive: true })

const results = []

results.push(await runCase('059-v01-auth', async (check) => {
  const dir = path.join(RUNTIME, 'v01')
  const wsA = path.join(dir, 'lib-a')
  const wsB = path.join(dir, 'lib-b')
  fs.mkdirSync(wsA, { recursive: true })
  fs.mkdirSync(wsB, { recursive: true })
  const policyPath = path.join(dir, 'policy.json')
  const credA = 'cred-' + crypto.randomBytes(12).toString('hex')
  const credB = 'cred-' + crypto.randomBytes(12).toString('hex')
  const pol = basePolicy(wsA, wsB, credA, credB)
  writePolicy(policyPath, pol)
  const srv = await startServer(bin, wsA, policyPath)
  try {
    const h = await postJson(srv.base, '/api/ref-intake/1/health', {})
    check(h.json.status === 'ok' && h.json.interface === VER, 'health ok')

    const okAuth = await postJson(srv.base, '/api/ref-intake/1/authorize', {
      cred: credA, version: VER, request_id: 'req-1', scope_book_id: 'b-101',
    })
    check(okAuth.json.status === 'ok', `auth ok got ${JSON.stringify(okAuth.json)}`)
    check(okAuth.json.principal === 'reader-user-a', 'principal match')
    check(okAuth.json.library_id === 'lib-a', 'library match')
    const ep1 = okAuth.json.grant_epoch
    check(ep1.startsWith('rie1:'), `epoch prefix ${ep1}`)

    const badVer = await postJson(srv.base, '/api/ref-intake/1/authorize', {
      cred: credA, version: 'wrong/1', request_id: 'req-2', scope_book_id: 'b-101',
    })
    check(badVer.json.status === 'version_mismatch', 'bad version rejected')

    const badCred = await postJson(srv.base, '/api/ref-intake/1/authorize', {
      cred: 'bad', version: VER, request_id: 'req-3', scope_book_id: 'b-101',
    })
    check(badCred.json.status === 'unauthorized', 'bad cred rejected')

    const outScope = await postJson(srv.base, '/api/ref-intake/1/authorize', {
      cred: credA, version: VER, request_id: 'req-4', scope_book_id: 'b-999',
    })
    check(outScope.json.status === 'unauthorized', 'out-of-scope book rejected')

    // Policy mutation + byte-identical restore must advance grant_epoch monotonically.
    const rawOrig = fs.readFileSync(policyPath, 'utf8')
    writePolicy(policyPath, { libraries: [], grants: [] })
    const revoked = await postJson(srv.base, '/api/ref-intake/1/authorize', {
      cred: credA, version: VER, request_id: 'req-5', scope_book_id: 'b-101',
    })
    check(revoked.json.status === 'unauthorized', 'revoked policy denied')

    fs.writeFileSync(policyPath, rawOrig, 'utf8')
    const restored = await postJson(srv.base, '/api/ref-intake/1/authorize', {
      cred: credA, version: VER, request_id: 'req-6', scope_book_id: 'b-101',
    })
    check(restored.json.status === 'ok', 'restored policy allowed')
    check(restored.json.grant_epoch !== ep1, `epoch must advance after restore: ${ep1} vs ${restored.json.grant_epoch}`)

    // env_str must mask AUTO_JADE_REF_INTAKE_* variables case-insensitively (Windows).
    const envLeak = await getText(srv.base, '/api/env_str?name=AUTO_JADE_REF_INTAKE_POLICY')
    check(envLeak.text === '' || envLeak.text === '""', `env_str leaked: ${envLeak.text}`)
    const envLeakLower = await getText(srv.base, '/api/env_str?name=auto_jade_ref_intake_policy')
    check(envLeakLower.text === '' || envLeakLower.text === '""', `env_str lowercase leaked: ${envLeakLower.text}`)
  } finally {
    stopServer(srv)
  }
}))

results.push(await runCase('059-v02-receive-idempotency', async (check) => {
  const dir = path.join(RUNTIME, 'v02')
  const wsA = path.join(dir, 'lib-a')
  const wsB = path.join(dir, 'lib-b')
  fs.mkdirSync(wsA, { recursive: true })
  fs.mkdirSync(wsB, { recursive: true })
  const policyPath = path.join(dir, 'policy.json')
  const credA = 'cred-' + crypto.randomBytes(12).toString('hex')
  const credB = 'cred-' + crypto.randomBytes(12).toString('hex')
  writePolicy(policyPath, basePolicy(wsA, wsB, credA, credB))
  const srv = await startServer(bin, wsA, policyPath)
  try {
    const auth = await postJson(srv.base, '/api/ref-intake/1/authorize', {
      cred: credA, version: VER, request_id: 'a-1', scope_book_id: 'b-101',
    })
    const epoch = auth.json.grant_epoch
    check(auth.json.status === 'ok', 'auth ok')

    const r1 = await postJson(srv.base, '/api/ref-intake/1/receive-ref', {
      cred: credA, version: VER, request_id: 'r-1', operation_id: 'op-100', grant_epoch: epoch,
      ref_payload: sampleRef(),
    })
    check(r1.json.status === 'ok', `receive ok got ${JSON.stringify(r1.json)}`)
    check(r1.json.idempotent_replay === false, 'first call not replay')
    check(r1.json.receipt.receipt_id.startsWith('jade-rcpt-'), 'receipt id format')
    check(r1.json.receipt.state === 'active', 'receipt active')
    check(r1.json.receipt.quote === '山雨欲来风满楼', 'quote stored')

    // Exact replay returns same receipt_id with idempotent_replay=true.
    const r2 = await postJson(srv.base, '/api/ref-intake/1/receive-ref', {
      cred: credA, version: VER, request_id: 'r-2', operation_id: 'op-100', grant_epoch: epoch,
      ref_payload: sampleRef(),
    })
    check(r2.json.status === 'ok' && r2.json.idempotent_replay === true, 'idempotent replay ok')
    check(r2.json.receipt.receipt_id === r1.json.receipt.receipt_id, 'same receipt id on replay')

    // Same operation_id with altered payload -> request_conflict.
    const conflict = await postJson(srv.base, '/api/ref-intake/1/receive-ref', {
      cred: credA, version: VER, request_id: 'r-3', operation_id: 'op-100', grant_epoch: epoch,
      ref_payload: sampleRef({ quote: '另一个引用' }),
    })
    check(conflict.json.status === 'request_conflict', `conflict got ${conflict.json.status}`)

    // Carrying note body -> invalid_input.
    const withBody = await postJson(srv.base, '/api/ref-intake/1/receive-ref', {
      cred: credA, version: VER, request_id: 'r-4', operation_id: 'op-101', grant_epoch: epoch,
      ref_payload: sampleRef({ body: 'full private note body' }),
    })
    check(withBody.json.status === 'invalid_input', 'body rejected')
    const withNoteBody = await postJson(srv.base, '/api/ref-intake/1/receive-ref', {
      cred: credA, version: VER, request_id: 'r-5', operation_id: 'op-102', grant_epoch: epoch,
      ref_payload: sampleRef({ note_body: 'full private note body' }),
    })
    check(withNoteBody.json.status === 'invalid_input', 'note_body rejected')
    const withObjBody = await postJson(srv.base, '/api/ref-intake/1/receive-ref', {
      cred: credA, version: VER, request_id: 'r-5b', operation_id: 'op-102b', grant_epoch: epoch,
      ref_payload: sampleRef({ body: { text: 'nested secret body' } }),
    })
    check(withObjBody.json.status === 'invalid_input', 'object body rejected')
    const withWsQuote = await postJson(srv.base, '/api/ref-intake/1/receive-ref', {
      cred: credA, version: VER, request_id: 'r-5c', operation_id: 'op-102c', grant_epoch: epoch,
      ref_payload: sampleRef({ quote: '   ' }),
    })
    check(withWsQuote.json.status === 'invalid_input', 'whitespace-only quote rejected')
    // Delimiter collision check: shifting '|' between title and author must conflict, NOT replay.
    const del1 = await postJson(srv.base, '/api/ref-intake/1/receive-ref', {
      cred: credA, version: VER, request_id: 'r-d1', operation_id: 'op-delim', grant_epoch: epoch,
      ref_payload: sampleRef({ title: 'a|b', author: 'c' }),
    })
    check(del1.json.status === 'ok', 'delimiter test 1 ok')
    const del2 = await postJson(srv.base, '/api/ref-intake/1/receive-ref', {
      cred: credA, version: VER, request_id: 'r-d2', operation_id: 'op-delim', grant_epoch: epoch,
      ref_payload: sampleRef({ title: 'a', author: 'b|c' }),
    })
    check(del2.json.status === 'request_conflict', `delimiter shift must conflict, got ${del2.json.status}`)

    // Stale grant epoch -> stale_grant.
    const stale = await postJson(srv.base, '/api/ref-intake/1/receive-ref', {
      cred: credA, version: VER, request_id: 'r-6', operation_id: 'op-103', grant_epoch: 'rie1:old:0:0',
      ref_payload: sampleRef(),
    })
    check(stale.json.status === 'stale_grant', 'stale grant rejected')

    // Out-of-scope book -> unauthorized.
    const oos = await postJson(srv.base, '/api/ref-intake/1/receive-ref', {
      cred: credA, version: VER, request_id: 'r-7', operation_id: 'op-104', grant_epoch: epoch,
      ref_payload: sampleRef({ book_id: 'b-999' }),
    })
    check(oos.json.status === 'unauthorized', 'out-of-scope book rejected')

    const storeFile = path.join(wsA, '.auto-jade', 'ref-intake', 'v1', 'receipts.json')
    check(fs.existsSync(storeFile), 'receipts.json persisted')
    const storeRaw = fs.readFileSync(storeFile, 'utf8')
    check(!storeRaw.includes('full private note body'), 'no body persisted')
  } finally {
    stopServer(srv)
  }
}))

results.push(await runCase('059-v03-receipt-cold-revoke', async (check) => {
  const dir = path.join(RUNTIME, 'v03')
  const wsA = path.join(dir, 'lib-a')
  const wsB = path.join(dir, 'lib-b')
  fs.mkdirSync(wsA, { recursive: true })
  fs.mkdirSync(wsB, { recursive: true })
  const policyPath = path.join(dir, 'policy.json')
  const credA = 'cred-' + crypto.randomBytes(12).toString('hex')
  const credB = 'cred-' + crypto.randomBytes(12).toString('hex')
  writePolicy(policyPath, basePolicy(wsA, wsB, credA, credB))

  let rcptId = ''
  let srv1 = await startServer(bin, wsA, policyPath)
  try {
    const auth = await postJson(srv1.base, '/api/ref-intake/1/authorize', {
      cred: credA, version: VER, request_id: 'a-1', scope_book_id: 'b-101',
    })
    const rec = await postJson(srv1.base, '/api/ref-intake/1/receive-ref', {
      cred: credA, version: VER, request_id: 'r-1', operation_id: 'op-cold-1', grant_epoch: auth.json.grant_epoch,
      ref_payload: sampleRef(),
    })
    check(rec.json.status === 'ok', 'initial receive ok')
    rcptId = rec.json.receipt.receipt_id

    const byId = await postJson(srv1.base, '/api/ref-intake/1/receipt', {
      cred: credA, version: VER, request_id: 'q-1', receipt_id: rcptId, operation_id: '',
    })
    check(byId.json.status === 'ok' && byId.json.receipt.quote === '山雨欲来风满楼', 'receipt by id')

    const byOp = await postJson(srv1.base, '/api/ref-intake/1/receipt', {
      cred: credA, version: VER, request_id: 'q-2', receipt_id: '', operation_id: 'op-cold-1',
    })
    check(byOp.json.status === 'ok' && byOp.json.receipt.receipt_id === rcptId, 'receipt by operation_id')
  } finally {
    stopServer(srv1)
  }

  // Cold restart Jade process on new port.
  const srv2 = await startServer(bin, wsA, policyPath)
  try {
    const afterCold = await postJson(srv2.base, '/api/ref-intake/1/receipt', {
      cred: credA, version: VER, request_id: 'q-3', receipt_id: rcptId, operation_id: '',
    })
    check(afterCold.json.status === 'ok' && afterCold.json.receipt.receipt_id === rcptId, 'cold restart persists receipt')
    check(afterCold.json.receipt.quote === '山雨欲来风满楼', 'cold restart quote intact')

    // Wrong principal cannot read receipt in lib-a.
    const wrongP = await postJson(srv2.base, '/api/ref-intake/1/receipt', {
      cred: credB, version: VER, request_id: 'q-4', receipt_id: rcptId, operation_id: '',
    })
    check(wrongP.json.status !== 'ok' && wrongP.json.receipt.quote === '', 'cross-principal denied zero leak')

    // Revoke receipt.
    const rev1 = await postJson(srv2.base, '/api/ref-intake/1/revoke', {
      cred: credA, version: VER, request_id: 'v-1', receipt_id: rcptId, reason: 'user_revoked',
    })
    check(rev1.json.status === 'ok' && rev1.json.already_revoked === false && rev1.json.revoked_at > 0, 'revoke ok')

    // Idempotent re-revoke.
    const rev2 = await postJson(srv2.base, '/api/ref-intake/1/revoke', {
      cred: credA, version: VER, request_id: 'v-2', receipt_id: rcptId, reason: 'retry',
    })
    check(rev2.json.status === 'ok' && rev2.json.already_revoked === true, 're-revoke idempotent')

    // Post-revoke receipt must return status=revoked and redact quote & locator.
    const postRev = await postJson(srv2.base, '/api/ref-intake/1/receipt', {
      cred: credA, version: VER, request_id: 'q-5', receipt_id: rcptId, operation_id: '',
    })
    check(postRev.json.status === 'revoked', `post-revoke status ${postRev.json.status}`)
    check(postRev.json.receipt.quote === '' && postRev.json.receipt.locator === '', 'post-revoke redacted')

    // Policy revocation blocks subsequent receipt calls.
    writePolicy(policyPath, { libraries: [], grants: [] })
    const denied = await postJson(srv2.base, '/api/ref-intake/1/receipt', {
      cred: credA, version: VER, request_id: 'q-6', receipt_id: rcptId, operation_id: '',
    })
    check(denied.json.status === 'unauthorized' && denied.json.receipt.quote === '', 'policy revoke blocks receipt')
  } finally {
    stopServer(srv2)
  }
}))

fs.mkdirSync(path.join(HERE, '.results'), { recursive: true })
fs.writeFileSync(path.join(HERE, '.results', 'summary.json'), JSON.stringify({ plan: 'PLAN-074', all_ok: true, results }, null, 2), 'utf8')
console.log(`ALL ${results.length}/${results.length} PLAN-074 CASES PASSED`)
