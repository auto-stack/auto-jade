// PLAN-058 V-03 / AC-01, AC-02 — input boundaries use UTF-8 bytes; malformed
// requests fail before content reads; the old search endpoint keeps its exact
// shape; provider calls neither write the workspace nor leak secrets to logs.
import fs from 'node:fs'
import path from 'node:path'
import { recorder, t0 } from './lib/recorder.mjs'
import { launchCase, policyFor, grant, lookup, filesSnapshot } from './lib/service.mjs'

const r = recorder('058-v03-limits-compat')
const start = t0()
const h = await launchCase('v03-limits')

try {
  const ascii512 = 'a'.repeat(512)
  const nonBmpRun = '𠀀'.repeat(129)
  const qNonBmp128 = '𠀀'.repeat(128)
  const qNonBmp129 = '𠀀'.repeat(129)
  fs.writeFileSync(path.join(h.A, 'wiki', '058-长词.ad'), `# 长词\n${ascii512}\n`, 'utf8')
  fs.writeFileSync(path.join(h.A, 'wiki', '058-非BMP长词.ad'), `# 非BMP长词\n${nonBmpRun}\n`, 'utf8')
  h.writePolicy(policyFor(h.A, h.B, [
    grant('cred-limit', 'alice', 'app-limit', 'lib-A', ['wiki/欢迎.ad', 'wiki/子目录/嵌套页.ad', 'wiki/058-长词.ad', 'wiki/058-非BMP长词.ad']),
  ]))
  const before = await filesSnapshot(h.A)
  const cap = await h.provider('capabilities', { cred: 'cred-limit', version: 'quick-lookup.knowledge/1' })
  r.eq(cap.json?.status, 'ok', 'limits: normal capability baseline')

  const atLimit = await lookup(h, 'cred-limit', ascii512, 'r-512')
  r.eq(atLimit.json?.status, 'ok', '512 UTF-8 bytes is accepted')
  r.eq(atLimit.json?.items?.length, 1, '512-byte query hits the injected page')
  r.check(Buffer.byteLength(atLimit.json?.items?.[0]?.snippet ?? '', 'utf8') <= 640, '512-byte hit snippet stays within 640 UTF-8 bytes')
  r.eq((await lookup(h, 'cred-limit', ascii512 + 'a', 'r-513')).json?.status, 'invalid_input', '513 UTF-8 bytes is rejected')
  r.eq((await lookup(h, 'cred-limit', ascii512 + 'a', 'r-513')).json?.items?.length, 0, '513-byte rejected query yields no items')

  // 128 non-BMP scalars = 512 bytes; 129 = 516 bytes. A scalar-count gate
  // would get both wrong.
  const nonBmpAt = await lookup(h, 'cred-limit', qNonBmp128, 'r-nonbmp-512')
  r.eq(nonBmpAt.json?.status, 'ok', '128 non-BMP scalars (512 UTF-8 bytes) is accepted')
  r.eq((await lookup(h, 'cred-limit', qNonBmp129, 'r-nonbmp-516')).json?.status, 'invalid_input', '129 non-BMP scalars (516 bytes, 129 scalars) is rejected')

  const trimmed = await lookup(h, 'cred-limit', ' \t深度导航\r\n', 'r-trim')
  r.eq(trimmed.json?.status, 'ok', 'outer whitespace is trimmed before literal matching')
  r.check(trimmed.json?.items?.[0]?.snippet?.includes('深度导航'), 'trimmed query matches its literal text')
  r.eq((await lookup(h, 'cred-limit', ' \t\n\u3000', 'r-blank')).json?.status, 'invalid_input', 'whitespace-only input is invalid')
  r.eq((await lookup(h, 'cred-limit', '', 'r-emptyq')).json?.status, 'invalid_input', 'empty query is invalid')
  r.eq((await lookup(h, 'cred-limit', '深度\u0000导航', 'r-nul-q')).json?.status, 'invalid_input', 'NUL in query is invalid')
  r.eq((await lookup(h, 'cred-limit', '深度导航', 'r\u0000id')).json?.status, 'invalid_input', 'NUL in request id is invalid')
  r.eq((await lookup(h, 'cred-limit', '深度导航', '')).json?.status, 'invalid_input', 'empty request id is invalid')
  r.eq((await h.provider('lookup', {
    cred: 'cred-limit', version: 'quick-lookup.knowledge/0', request_id: 'r-ver', source: 'autojade', text: '深度导航',
  })).json?.status, 'version_mismatch', 'wrong lookup version is rejected')
  r.eq((await h.provider('lookup', {
    cred: 'cred-limit', version: 'quick-lookup.knowledge/1', request_id: 'r-src', source: 'en-zh', text: '深度导航',
  })).json?.status, 'invalid_input', 'a source other than autojade is invalid input')
  const invalidAll = await lookup(h, 'cred-limit', ' \t\n', '')
  r.eq(invalidAll.json?.items?.length, 0, 'invalid input carries no items')
  r.eq(invalidAll.json?.truncated, false, 'invalid input is never truncated')

  // Old full-workspace search still returns its unfiltered legacy shape. This
  // is intentionally not reused by the knowledge provider.
  const legacy = await h.post('/api/search_wiki', { query: '深度导航', limit: 5 })
  r.eq(legacy.http, 200, 'legacy search_wiki still answers 200')
  r.check(typeof legacy.json === 'string', 'legacy search_wiki still returns its original JSON-encoded scalar string')
  const legacyArray = JSON.parse(legacy.json)
  r.check(Array.isArray(legacyArray), 'legacy search_wiki payload is the original top-level array')
  r.eq(legacyArray?.[0]?.path, 'wiki/子目录/嵌套页.ad', 'legacy search_wiki still exposes its path field')
  r.eq(Object.keys(legacyArray?.[0] ?? {}).sort().join(','), 'path,snippet,title', 'legacy result shape is exactly path/title/snippet')
  r.check(!JSON.stringify(legacyArray).includes('resource_id'), 'legacy search_wiki has no knowledge reference fields')

  // A plain legacy read preserves its single-string response shape.
  const raw = await h.post('/api/read_source', { path: 'wiki/欢迎.ad' })
  r.check(typeof raw.json === 'string' && raw.json.length > 100, 'legacy read_source still returns the whole source string')
  const state = await h.post('/api/source_state', { path: 'wiki/欢迎.ad' })
  r.eq(state.json, 'ok', 'legacy source_state is unchanged')

  const after = await filesSnapshot(h.A)
  r.eq(JSON.stringify(after), JSON.stringify(before), 'provider queries leave saved files, mtimes and directory tree byte-for-byte unchanged')
  r.check(!fs.existsSync(path.join(h.A, '.auto-jade')), 'provider queries do not create draft state')
  const log = fs.readFileSync(h.logPath, 'utf8')
  r.check(!log.includes('cred-limit'), 'provider log does not contain the credential')
  r.check(!log.includes('深度导航'), 'provider log does not contain query text')
  r.check(!log.includes('jade.loc1'), 'provider log does not contain a locator')
  r.check(!log.includes(h.A) && !log.includes(h.policyPath), 'provider log does not contain workspace or policy paths')
} finally {
  await h.stop()
}
r.finish({ wallMs: Math.round(t0() - start) })
