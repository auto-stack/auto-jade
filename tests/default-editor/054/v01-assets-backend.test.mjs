// PLAN-054 · V-01 / V-02 / V-03 backend HTTP verification (port 9547):
//   - Same filename in two directories with distinct PNG bytes -> distinct resolved_path, sha256, data_b64
//   - Valid JPEG read, CJK + spaces + parens + angle-brackets + title paths
//   - 047 Move (lc_plan_b / lc_impact_b / lc_commit_b) & 050 Save-As (asset_save_as_preview / apply)
//     relative path rewrite preserving alt, title, escapes, fenced code, and untouched bytes
//   - Exclusive attachment creation (O_EXCL): unique rename, identical-hash reuse,
//     conflict refusal (NEVER overwrites!), ordinary attachment, untitled-doc guard
//   - Remote URL block (zero network), out-of-scope escape block, symlink block,
//     missing/corrupt image rejection, real perm-denied, and injectable perm-denied/copy-fail faults.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { HERE, recorder, t0 } from './lib/recorder.mjs'
import { startBackend } from './lib/backend.mjs'

const r = recorder('054-v01-assets-backend')
const PORT = Number(process.env.AUTO_JADE_054_PORT ?? 9547)
const RUNTIME = path.join(HERE, '.runtime', 'v01-backend')
fs.rmSync(RUNTIME, { recursive: true, force: true })
const ws = path.join(RUNTIME, 'ws')
fs.mkdirSync(ws, { recursive: true })

// Construct valid PNG bytes with configurable RGB pixel color (CRC-valid).
function makePng(rgb) {
  const crcTable = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    crcTable[n] = c >>> 0
  }
  const crc32 = (buf) => {
    let c = 0xffffffff
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const t = Buffer.from(type, 'ascii')
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length, 0)
    const body = Buffer.concat([t, data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body), 0)
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(2, 0)
  ihdr.writeUInt32BE(2, 4)
  ihdr[8] = 8
  ihdr[9] = 2 // RGB
  const raw = Buffer.from([
    0, rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2],
    0, rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2],
  ])
  const idat = zlib.deflateSync(raw)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// Minimal valid baseline JPEG (1x1) containing SOI + SOF0 (1x1) + SOS + EOI.
function makeMinimalJpeg() {
  return Buffer.from([
    0xff, 0xd8, // SOI
    0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00, // SOF0 1x1
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, // SOS
    0x00, // scan byte
    0xff, 0xd9, // EOI
  ])
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex')

const RED_PNG = makePng([220, 30, 30])
const BLUE_PNG = makePng([30, 90, 230])
const GREEN_PNG = makePng([20, 190, 90])
const VALID_JPG = makeMinimalJpeg()
const CORRUPT_PNG = Buffer.from('\x89PNG\r\n\x1a\nCORRUPTED_BYTES', 'latin1')

// Seed workspace fixtures
fs.mkdirSync(path.join(ws, 'dir_a', 'assets'), { recursive: true })
fs.mkdirSync(path.join(ws, 'dir_b', 'assets'), { recursive: true })
fs.mkdirSync(path.join(ws, 'wiki', '中文 附件'), { recursive: true })
fs.mkdirSync(path.join(ws, 'wiki', 'assets'), { recursive: true })
fs.mkdirSync(path.join(ws, 'archive'), { recursive: true })

fs.writeFileSync(path.join(ws, 'dir_a', 'assets', 'diagram.png'), RED_PNG)
fs.writeFileSync(path.join(ws, 'dir_b', 'assets', 'diagram.png'), BLUE_PNG)
fs.writeFileSync(path.join(ws, 'wiki', '中文 附件', '架构 图 (1).png'), GREEN_PNG)
fs.writeFileSync(path.join(ws, 'wiki', 'assets', 'photo.jpg'), VALID_JPG)
fs.writeFileSync(path.join(ws, 'wiki', 'assets', 'corrupt.png'), CORRUPT_PNG)
fs.writeFileSync(path.join(ws, 'wiki', 'assets', 'existing.png'), RED_PNG)

const outsideFile = path.join(RUNTIME, 'outside-secret.png')
fs.writeFileSync(outsideFile, BLUE_PNG)
const symlinkPath = path.join(ws, 'wiki', 'assets', 'sym.png')
fs.symlinkSync(outsideFile, symlinkPath)

const DOC_MD = [
  '---',
  'title: 系统架构',
  '---',
  '# 系统架构说明',
  '',
  '![架构 \\[v1\\]](<./中文 附件/架构 图 (1).png> "图 1：系统架构示意")',
  '',
  '![照片](./assets/photo.jpg "照片说明")',
  '',
  '```md',
  '![代码块内不改](./assets/photo.jpg "保留")',
  '```',
  '',
  '转义 \\!\\[不改](./assets/photo.jpg) 与 \\[链接](./assets/photo.jpg) 与行内 `./assets/photo.jpg` 保持原样。',
  '',
].join('\n')
fs.writeFileSync(path.join(ws, 'wiki', '说明.md'), DOC_MD, 'utf8')

const back = await startBackend({ ws, port: PORT })
const started = t0()
try {
  // ---- V-01: Same filename in two dirs returns distinct bytes & resolved paths ----
  const ra = await back.post('asset_read', { doc_path: 'dir_a/note.md', href: './assets/diagram.png' })
  const rb = await back.post('asset_read', { doc_path: 'dir_b/note.md', href: './assets/diagram.png' })
  r.eq(ra.ok, true, 'V-01 dir_a asset_read ok')
  r.eq(rb.ok, true, 'V-01 dir_b asset_read ok')
  r.eq(ra.resolved_path, 'dir_a/assets/diagram.png', 'V-01 dir_a resolved_path exact')
  r.eq(rb.resolved_path, 'dir_b/assets/diagram.png', 'V-01 dir_b resolved_path exact')
  r.eq(ra.sha256, sha256(RED_PNG), 'V-01 dir_a sha256 matches RED_PNG')
  r.eq(rb.sha256, sha256(BLUE_PNG), 'V-01 dir_b sha256 matches BLUE_PNG')
  r.check(ra.sha256 !== rb.sha256, 'V-01 same filename across dirs distinguishes distinct pixels')
  r.eq(Buffer.from(ra.data_b64, 'base64'), RED_PNG, 'V-01 dir_a base64 bytes match RED_PNG verbatim')
  r.eq(Buffer.from(rb.data_b64, 'base64'), BLUE_PNG, 'V-01 dir_b base64 bytes match BLUE_PNG verbatim')

  // ---- V-01: CJK + spaces + parens + angle-brackets + JPEG ----
  const rcjk = await back.post('asset_read', { doc_path: 'wiki/说明.md', href: '<./中文 附件/架构 图 (1).png>' })
  r.eq(rcjk.ok, true, 'V-01 CJK/space/parens/angle-bracket asset_read ok')
  r.eq(rcjk.mime, 'image/png', 'V-01 CJK PNG mime')
  r.eq(rcjk.sha256, sha256(GREEN_PNG), 'V-01 CJK PNG sha256 exact')

  const rjpg = await back.post('asset_read', { doc_path: 'wiki/说明.md', href: './assets/photo.jpg' })
  r.eq(rjpg.ok, true, 'V-01 JPEG asset_read ok')
  r.eq(rjpg.mime, 'image/jpeg', 'V-01 JPEG mime')
  r.eq(rjpg.sha256, sha256(VALID_JPG), 'V-01 JPEG sha256 exact')

  // ---- V-01: Save-As relative path rewrite preview & targeted apply ----
  const pv = await back.postRaw('asset_save_as_preview', {
    old_path: 'wiki/说明.md',
    new_path: 'archive/说明.md',
    body: DOC_MD,
  })
  const pvLines = String(pv).split('\n').filter(Boolean)
  r.eq(pvLines[0], 'S|ok|2', 'V-01 Save-As preview lists exactly 2 real image rewrites (skips fence, escape, inline code)')
  r.check(pvLines.some((l) => l.includes('./中文 附件/架构 图 (1).png|../wiki/中文 附件/架构 图 (1).png')), 'V-01 Save-As preview includes CJK/space/parens rewrite', pv)
  r.check(pvLines.some((l) => l.includes('./assets/photo.jpg|../wiki/assets/photo.jpg')), 'V-01 Save-As preview includes photo.jpg rewrite', pv)

  const applied = await back.postRaw('asset_save_as_apply', {
    old_path: 'wiki/说明.md',
    new_path: 'archive/说明.md',
    body: DOC_MD,
  })
  r.check(String(applied).startsWith('ok\n'), 'V-01 Save-As apply returns ok envelope')
  const rewritten = String(applied).slice(3)
  r.check(rewritten.includes('![架构 \\[v1\\]](<../wiki/中文 附件/架构 图 (1).png> "图 1：系统架构示意")'), 'V-01 Save-As rewrite preserves escaped alt, angle brackets, and title', rewritten)
  r.check(rewritten.includes('![照片](../wiki/assets/photo.jpg "照片说明")'), 'V-01 Save-As rewrite preserves photo title')
  r.check(rewritten.includes('![代码块内不改](./assets/photo.jpg "保留")'), 'V-01 Save-As rewrite leaves fenced code untouched')
  r.check(rewritten.includes('转义 \\!\\[不改](./assets/photo.jpg) 与 \\[链接](./assets/photo.jpg) 与行内 `./assets/photo.jpg` 保持原样。'), 'V-01 Save-As rewrite leaves escaped image/link and inline code untouched')

  // ---- V-01: 047 Move preview & commit rewrites relative image links cleanly ----
  const imp = await back.postRaw('lc_impact_b', { bundle: 'move|wiki/说明.md|archive|' })
  r.check(String(imp).startsWith('S|ok'), 'V-01 047 move impact preview ok', imp)
  r.check(String(imp).includes('M|wiki/说明.md|archive/说明.md'), 'V-01 047 move impact lists move pair')
  r.check(String(imp).includes('./中文 附件/架构 图 (1).png|../wiki/中文 附件/架构 图 (1).png'), 'V-01 047 move impact previews CJK image rewrite')
  const plan = await back.postRaw('lc_plan_b', { bundle: 'move|wiki/说明.md|archive|' })
  const basis = String(plan).split('|')[2]
  const commit = await back.postRaw('lc_commit_b', { bundle: `move|wiki/说明.md|archive||${basis}` })
  r.check(String(commit).startsWith('RC1|ok|'), 'V-01 047 move commit succeeds', commit)
  const movedBody = fs.readFileSync(path.join(ws, 'archive', '说明.md'), 'utf8')
  r.eq(movedBody, rewritten, 'V-01 047 move committed bytes match exact targeted rewrite')

  // Verify moved document can STILL resolve its relative image from its new directory!
  const rafter = await back.post('asset_read', { doc_path: 'archive/说明.md', href: '<../wiki/中文 附件/架构 图 (1).png>' })
  r.eq(rafter.ok, true, 'V-01 moved doc resolves rewritten relative image path')
  r.eq(rafter.sha256, sha256(GREEN_PNG), 'V-01 moved doc resolves exact original GREEN_PNG bytes')

  // ---- V-02: Attachment inspection, O_EXCL unique naming, identical-hash reuse, ordinary file ----
  const unt = await back.post('asset_inspect_target', { doc_path: '', target_dir: 'assets', filename: 'a.png', content_sha256: sha256(RED_PNG) })
  r.eq(unt.ok, false, 'V-02 untitled doc inspect refused')
  r.eq(unt.error, 'untitled-doc', 'V-02 untitled doc error code')

  const inspDiff = await back.post('asset_inspect_target', {
    doc_path: 'wiki/other.md',
    target_dir: 'assets',
    filename: 'existing.png',
    content_sha256: sha256(BLUE_PNG),
  })
  r.eq(inspDiff.ok, true, 'V-02 inspect conflict (different content) ok')
  r.eq(inspDiff.exists, true, 'V-02 inspect detects existing file')
  r.eq(inspDiff.same_content, false, 'V-02 inspect detects different content')
  r.eq(inspDiff.suggested_name, 'existing-2.png', 'V-02 inspect proposes unique name existing-2.png')

  // fail-if-exists and reuse MUST refuse on different content and NEVER overwrite!
  const refuseFail = await back.post('asset_insert', {
    doc_path: 'wiki/other.md', target_dir: 'assets', filename: 'existing.png',
    b64_bytes: BLUE_PNG.toString('base64'), policy: 'fail-if-exists',
  })
  r.eq(refuseFail.ok, false, 'V-02 fail-if-exists refuses existing file')
  r.eq(refuseFail.error, 'target-exists', 'V-02 fail-if-exists error code')

  const refuseReuse = await back.post('asset_insert', {
    doc_path: 'wiki/other.md', target_dir: 'assets', filename: 'existing.png',
    b64_bytes: BLUE_PNG.toString('base64'), policy: 'reuse',
  })
  r.eq(refuseReuse.ok, false, 'V-02 reuse refuses different content')
  r.eq(refuseReuse.error, 'conflict-different-content', 'V-02 reuse conflict error code')
  r.eq(fs.readFileSync(path.join(ws, 'wiki', 'assets', 'existing.png')), RED_PNG, 'V-02 original existing.png untouched after refusals')

  // unique policy writes existing-2.png via O_EXCL leaving existing.png intact!
  const insUniq = await back.post('asset_insert', {
    doc_path: 'wiki/other.md', target_dir: 'assets', filename: 'existing.png',
    b64_bytes: BLUE_PNG.toString('base64'), policy: 'unique',
  })
  r.eq(insUniq.ok, true, 'V-02 unique insert succeeds')
  r.eq(insUniq.filename, 'existing-2.png', 'V-02 unique insert created existing-2.png')
  r.eq(insUniq.rel_path, './assets/existing-2.png', 'V-02 unique insert relative path')
  r.eq(insUniq.markdown, '![existing-2](./assets/existing-2.png)', 'V-02 unique insert markdown snippet')
  r.eq(fs.readFileSync(path.join(ws, 'wiki', 'assets', 'existing.png')), RED_PNG, 'V-02 existing.png original RED_PNG bytes preserved')
  r.eq(fs.readFileSync(path.join(ws, 'wiki', 'assets', 'existing-2.png')), BLUE_PNG, 'V-02 existing-2.png BLUE_PNG bytes verified')

  // Identical content inspect + reuse!
  const inspSame = await back.post('asset_inspect_target', {
    doc_path: 'wiki/other.md', target_dir: 'assets', filename: 'existing.png',
    content_sha256: sha256(RED_PNG),
  })
  r.eq(inspSame.same_content, true, 'V-02 inspect detects identical content')
  const insReuse = await back.post('asset_insert', {
    doc_path: 'wiki/other.md', target_dir: 'assets', filename: 'existing.png',
    b64_bytes: RED_PNG.toString('base64'), policy: 'reuse',
  })
  r.eq(insReuse.ok, true, 'V-02 reuse identical content succeeds')
  r.eq(insReuse.reused, true, 'V-02 reuse marks reused=true')
  r.eq(insReuse.written, false, 'V-02 reuse marks written=false')

  // Ordinary non-image attachment (.txt)
  const specBytes = Buffer.from('附件内容 UTF-8\n', 'utf8')
  const insDoc = await back.post('asset_insert', {
    doc_path: 'wiki/other.md', target_dir: 'assets', filename: '设计说明.txt',
    b64_bytes: specBytes.toString('base64'), policy: 'unique',
  })
  r.eq(insDoc.ok, true, 'V-02 ordinary attachment insert succeeds')
  r.eq(insDoc.markdown, '[设计说明.txt](./assets/设计说明.txt)', 'V-02 ordinary attachment generates standard link')
  r.eq(fs.readFileSync(path.join(ws, 'wiki', 'assets', '设计说明.txt')), specBytes, 'V-02 ordinary attachment bytes verified')

  // ---- V-03: Remote URL, out-of-scope, symlink, missing, corrupt, and faults ----
  const rem = await back.post('asset_read', { doc_path: 'wiki/other.md', href: 'https://example.invalid/net.png' })
  r.eq(rem.ok, false, 'V-03 remote URL blocked')
  r.eq(rem.error, 'remote-blocked', 'V-03 remote URL error code')

  const esc = await back.post('asset_read', { doc_path: 'wiki/other.md', href: '../../outside-secret.png' })
  r.eq(esc.ok, false, 'V-03 out-of-scope escape blocked')
  r.eq(esc.error, 'out-of-scope', 'V-03 out-of-scope error code')

  const sym = await back.post('asset_read', { doc_path: 'wiki/other.md', href: './assets/sym.png' })
  r.eq(sym.ok, false, 'V-03 symlink read blocked')
  r.eq(sym.error, 'out-of-scope', 'V-03 symlink error code')

  const miss = await back.post('asset_read', { doc_path: 'wiki/other.md', href: './assets/missing.png' })
  r.eq(miss.ok, false, 'V-03 missing image returns error')
  r.eq(miss.error, 'not-found', 'V-03 missing image error code')

  const corr = await back.post('asset_read', { doc_path: 'wiki/other.md', href: './assets/corrupt.png' })
  r.eq(corr.ok, false, 'V-03 corrupt PNG read rejected')
  r.eq(corr.error, 'corrupt-image', 'V-03 corrupt PNG read error code')

  const corrIns = await back.post('asset_insert', {
    doc_path: 'wiki/other.md', target_dir: 'assets', filename: 'bad.png',
    b64_bytes: CORRUPT_PNG.toString('base64'), policy: 'unique',
  })
  r.eq(corrIns.ok, false, 'V-03 corrupt PNG insert rejected')
  r.eq(corrIns.error, 'corrupt-image', 'V-03 corrupt PNG insert error code')
  r.eq(fs.existsSync(path.join(ws, 'wiki', 'assets', 'bad.png')), false, 'V-03 corrupt PNG insert writes zero files')

  // Fault injection: perm-denied & copy-fail (dedicated short-lived backends on PORT+1 / PORT+2)
  const backPerm = await startBackend({ ws, port: PORT + 1, env: { AUTO_JADE_ASSET_FAULT: 'perm-denied' } })
  try {
    const f1 = await backPerm.post('asset_insert', {
      doc_path: 'wiki/other.md', target_dir: 'assets', filename: 'no-perm.png',
      b64_bytes: GREEN_PNG.toString('base64'), policy: 'unique',
    })
    r.eq(f1.ok, false, 'V-03 perm-denied fault rejected')
    r.eq(f1.error, 'perm-denied', 'V-03 perm-denied fault code')
    r.eq(fs.existsSync(path.join(ws, 'wiki', 'assets', 'no-perm.png')), false, 'V-03 perm-denied fault writes zero files')
  } finally {
    await backPerm.stop()
  }

  const backCopy = await startBackend({ ws, port: PORT + 2, env: { AUTO_JADE_ASSET_FAULT: 'copy-fail' } })
  try {
    const f2 = await backCopy.post('asset_insert', {
      doc_path: 'wiki/other.md', target_dir: 'assets', filename: 'copy-fail.png',
      b64_bytes: GREEN_PNG.toString('base64'), policy: 'unique',
    })
    r.eq(f2.ok, false, 'V-03 copy-fail fault rejected')
    r.eq(f2.error, 'copy-fail', 'V-03 copy-fail fault code')
    r.eq(fs.existsSync(path.join(ws, 'wiki', 'assets', 'copy-fail.png')), false, 'V-03 copy-fail fault writes zero files')
  } finally {
    await backCopy.stop()
  }
} finally {
  await back.stop()
}

r.finish({ wallMs: Math.round(t0() - started) })
