// PLAN-054 · V-01 / V-02 / V-03 Vue Chromium end-to-end verification (ports 9547 / 5481):
//   - Relative image preview across two directories with same filename & distinct pixels
//   - Broken/missing image placeholder preserving alt, relative path & localized reason
//   - Remote https:// URL placeholder with ZERO outgoing external network requests
//   - Insert Attachment dialog: target dir, conflict warning (different content),
//     cancel zero-write, unique filename creation (diagram-2.png), ordinary attachment,
//     single-step undo keeping disk attachment & shared references intact
//   - Save As across directories: relative path rewrite preview (cancel zero-write,
//     then confirm targeted rewrite preserving title/alt/escapes)
//   - Stale-tab / revision-drift guard during insert: surfaces unreferenced copy notice
//     with exact saved path, never inserts into wrong tab, never deletes file on disk!
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { chromium } from '@playwright/test'
import { HERE, recorder, t0 } from './lib/recorder.mjs'
import { ensureVue } from './lib/session.mjs'

const r = recorder('054-v02-v03-vue-assets')
const RUNTIME = path.join(HERE, '.runtime', 'v02-vue')
fs.rmSync(RUNTIME, { recursive: true, force: true })
const ws = path.join(RUNTIME, 'ws')
const dataDir = path.join(RUNTIME, 'data')
fs.mkdirSync(path.join(ws, 'dir_a', 'assets'), { recursive: true })
fs.mkdirSync(path.join(ws, 'dir_b', 'assets'), { recursive: true })
fs.mkdirSync(path.join(ws, 'wiki', 'assets'), { recursive: true })
fs.mkdirSync(path.join(ws, 'archive'), { recursive: true })
fs.mkdirSync(dataDir, { recursive: true })

function makePng(rgb, size = 16) {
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
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const rows = []
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 3)
    row[0] = 0
    for (let x = 0; x < size; x++) {
      row[1 + x * 3] = rgb[0]
      row[1 + x * 3 + 1] = rgb[1]
      row[1 + x * 3 + 2] = rgb[2]
    }
    rows.push(row)
  }
  const idat = zlib.deflateSync(Buffer.concat(rows))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex')
const RED_PNG = makePng([220, 40, 40])
const BLUE_PNG = makePng([40, 100, 235])
const GREEN_PNG = makePng([30, 185, 95])
const PURPLE_PNG = makePng([150, 50, 210])

fs.writeFileSync(path.join(ws, 'dir_a', 'assets', 'diagram.png'), RED_PNG)
fs.writeFileSync(path.join(ws, 'dir_b', 'assets', 'diagram.png'), BLUE_PNG)
fs.writeFileSync(path.join(ws, 'wiki', 'assets', 'arch-diagram.png'), GREEN_PNG)
fs.writeFileSync(path.join(ws, 'wiki', 'assets', 'diagram.png'), RED_PNG)

const DOC_A = [
  '# A 目录文档',
  '',
  '![系统架构图](./assets/diagram.png "图 1：A 目录红图")',
  '',
  '![流程图](./assets/missing.png "缺失图题")',
  '',
  '![远程示例](https://remote.invalid/never-fetch.png "远程图题")',
  '',
].join('\n')

const DOC_B = [
  '# B 目录文档',
  '',
  '![系统架构图](./assets/diagram.png "图 2：B 目录蓝图")',
  '',
].join('\n')

const DOC_WIKI = [
  '# 系统架构说明',
  '',
  '![系统架构](./assets/arch-diagram.png "图 1：系统架构示意")',
  '',
  '![既有图](./assets/diagram.png "既有引用")',
  '',
  '![流程图](./assets/missing.png)',
  '',
].join('\n')

fs.writeFileSync(path.join(ws, 'dir_a', '说明.md'), DOC_A, 'utf8')
fs.writeFileSync(path.join(ws, 'dir_b', '说明.md'), DOC_B, 'utf8')
fs.writeFileSync(path.join(ws, 'wiki', '说明.md'), DOC_WIKI, 'utf8')

const session = await ensureVue('v02-v03', {
  ws,
  backCwd: RUNTIME,
  backEnv: { AUTO_JADE_DATA_DIR: dataDir },
})

const externalRequests = []
const browser = await chromium.launch({ headless: true })
let bodyWallMs = 0
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  page.on('request', (req) => {
    const u = req.url()
    if (/^https?:\/\//i.test(u) && !u.startsWith('http://127.0.0.1:') && !u.startsWith('http://localhost:')) {
      externalRequests.push(u)
    }
  })

  await page.goto(session.url)
  await page.getByText('EXPLORER', { exact: true }).waitFor({ state: 'visible', timeout: 15000 })
  const bodyStart = t0()

  const openAndWait = async (rel) => {
    await page.evaluate((p) => (window).__autoJadeStore.Open(p), rel)
    for (let i = 0; i < 60; i++) {
      const ap = await page.evaluate(() => (window).__autoJadeStore.active_path.value)
      if (ap === rel) break
      await page.waitForTimeout(30)
    }
  }

  // ---- 1. V-01: Preview dir_a/说明.md (red diagram, missing placeholder, remote zero-fetch) ----
  await openAndWait('dir_a/说明.md')
  await page.getByRole('button', { name: '只读预览 (Ctrl+E)' }).click()
  const imgA = page.locator('[data-image-state="loaded"] img.image-node__img').first()
  await imgA.waitFor({ state: 'visible', timeout: 5000 })
  const wrapA = page.locator('[data-image-state="loaded"]').first()
  r.eq(await wrapA.getAttribute('data-resolved-path'), 'dir_a/assets/diagram.png', 'V-01 Vue dir_a resolved path exact')
  r.eq(await wrapA.getAttribute('data-asset-sha256'), sha256(RED_PNG), 'V-01 Vue dir_a sha256 matches RED_PNG')
  r.eq(await imgA.getAttribute('alt'), '系统架构图', 'V-01 Vue dir_a img alt preserved')
  r.eq(await imgA.getAttribute('title'), '图 1：A 目录红图', 'V-01 Vue dir_a img title preserved (NOT alt)')

  const broken = page.locator('[data-image-state="error"]').first()
  await broken.waitFor({ state: 'visible', timeout: 5000 })
  const brokenText = await broken.innerText()
  r.check(brokenText.includes('alt: 流程图'), 'V-03 broken placeholder shows alt', brokenText)
  r.check(brokenText.includes('./assets/missing.png'), 'V-03 broken placeholder shows original path', brokenText)
  r.check(brokenText.includes('文件不存在'), 'V-03 broken placeholder shows localized reason', brokenText)

  const remote = page.locator('[data-image-state="remote"]').first()
  await remote.waitFor({ state: 'visible', timeout: 5000 })
  const remoteText = await remote.innerText()
  r.check(remoteText.includes('https://remote.invalid/never-fetch.png'), 'V-03 remote placeholder shows URL', remoteText)
  r.eq(await remote.locator('img').count(), 0, 'V-03 remote placeholder emits zero <img> tags')
  r.eq(externalRequests.length, 0, 'V-03 zero external network requests triggered for remote image')

  // ---- 2. V-01: Preview dir_b/说明.md (same filename ./assets/diagram.png -> distinct BLUE_PNG!) ----
  await openAndWait('dir_b/说明.md')
  await page.getByRole('button', { name: '只读预览 (Ctrl+E)' }).click()
  const imgB = page.locator('[data-image-state="loaded"] img.image-node__img').first()
  await imgB.waitFor({ state: 'visible', timeout: 5000 })
  const wrapB = page.locator('[data-image-state="loaded"]').first()
  r.eq(await wrapB.getAttribute('data-resolved-path'), 'dir_b/assets/diagram.png', 'V-01 Vue dir_b resolved path exact')
  r.eq(await wrapB.getAttribute('data-asset-sha256'), sha256(BLUE_PNG), 'V-01 Vue dir_b sha256 matches BLUE_PNG')
  r.check((await wrapB.getAttribute('data-asset-sha256')) !== sha256(RED_PNG), 'V-01 Vue same-name image across dirs renders distinct image pixels')

  // ---- 3. V-02: Insert Attachment conflict dialog (cancel zero-write, unique rename, ordinary file, single-undo) ----
  await openAndWait('wiki/说明.md')
  await page.getByRole('button', { name: '只读预览 (Ctrl+E)' }).click()
  await page.locator('[data-image-state="loaded"]').first().waitFor({ state: 'visible', timeout: 5000 })

  // Trigger attachment insert with conflicting filename diagram.png (different bytes = BLUE_PNG)
  await page.evaluate(({ b64, sha }) => (window).__autoJadeStore.AssetPrepare('diagram.png', b64, sha, true), {
    b64: BLUE_PNG.toString('base64'),
    sha: sha256(BLUE_PNG),
  })
  const assetDlg = page.getByRole('dialog')
  await assetDlg.getByText('插入附件 / 图片').waitFor({ state: 'visible', timeout: 5000 })
  r.check((await assetDlg.getByText('目标目录：wiki/assets/').count()) >= 1, 'V-02 insert dialog displays target dir wiki/assets/')
  r.check((await assetDlg.getByText('同名文件 diagram.png 已存在（内容不同）').count()) >= 1, 'V-02 insert dialog displays conflict warning')
  r.check((await assetDlg.getByText(/自动生成唯一文件名（diagram-2\.png）/).count()) >= 1, 'V-02 insert dialog offers unique filename diagram-2.png')

  // Save screenshot evidence to plan-artifacts/plan-054/
  const evidenceDir = '/home/zpm/autostack/plan-artifacts/plan-054'
  fs.mkdirSync(evidenceDir, { recursive: true })
  await page.screenshot({ path: path.join(evidenceDir, 'v02-insert-conflict-dialog.png') })

  // First test Cancel -> ZERO disk writes!
  await assetDlg.getByRole('button', { name: '取消', exact: true }).click()
  await page.waitForTimeout(80)
  r.eq(fs.existsSync(path.join(ws, 'wiki', 'assets', 'diagram-2.png')), false, 'V-03 cancel insert produces zero disk writes')
  r.eq(fs.readFileSync(path.join(ws, 'wiki', 'assets', 'diagram.png')), RED_PNG, 'V-03 cancel preserves original diagram.png')

  // Re-open and Confirm -> creates diagram-2.png and inserts ONE relative Markdown image reference!
  await page.evaluate(({ b64, sha }) => (window).__autoJadeStore.AssetPrepare('diagram.png', b64, sha, true), {
    b64: BLUE_PNG.toString('base64'),
    sha: sha256(BLUE_PNG),
  })
  await assetDlg.getByRole('button', { name: '确认插入' }).click()
  for (let i = 0; i < 80; i++) {
    const done = await page.evaluate(() => !(window).__autoJadeStore.asset_open.value)
    if (done && fs.existsSync(path.join(ws, 'wiki', 'assets', 'diagram-2.png'))) break
    await page.waitForTimeout(30)
  }
  r.eq(fs.existsSync(path.join(ws, 'wiki', 'assets', 'diagram-2.png')), true, 'V-02 unique diagram-2.png created on disk')
  r.eq(fs.readFileSync(path.join(ws, 'wiki', 'assets', 'diagram-2.png')), BLUE_PNG, 'V-02 diagram-2.png bytes exact')
  r.eq(fs.readFileSync(path.join(ws, 'wiki', 'assets', 'diagram.png')), RED_PNG, 'V-02 original diagram.png bytes untouched')
  const bodyAfterImg = await page.evaluate(() => (window).__autoJadeStore.active_body.value)
  r.check(bodyAfterImg.includes('![diagram-2](./assets/diagram-2.png)'), 'V-02 relative image reference inserted into document', bodyAfterImg)
  r.check((await page.getByText('附件已安全落盘').count()) >= 1, 'V-02 status bar shows 附件已安全落盘')

  // Insert ordinary attachment (report.txt), then UNDO in ONE step!
  const reportBuf = Buffer.from('普通附件正文\n', 'utf8')
  await page.evaluate(({ b64, sha }) => (window).__autoJadeStore.AssetPrepare('report.txt', b64, sha, false), {
    b64: reportBuf.toString('base64'),
    sha: sha256(reportBuf),
  })
  await assetDlg.getByRole('button', { name: '确认插入' }).click()
  for (let i = 0; i < 80; i++) {
    const done = await page.evaluate(() => !(window).__autoJadeStore.asset_open.value)
    if (done && fs.existsSync(path.join(ws, 'wiki', 'assets', 'report.txt'))) break
    await page.waitForTimeout(30)
  }
  r.eq(fs.readFileSync(path.join(ws, 'wiki', 'assets', 'report.txt')), reportBuf, 'V-02 ordinary attachment bytes verified')
  const bodyAfterTxt = await page.evaluate(() => (window).__autoJadeStore.active_body.value)
  r.check(bodyAfterTxt.includes('[report.txt](./assets/report.txt)'), 'V-02 ordinary attachment link inserted')

  // Single-step Undo: removes ONLY [report.txt](./assets/report.txt), keeps diagram-2 & existing refs AND keeps report.txt on disk!
  await page.evaluate(() => (window).__autoJadeStore.ActUndo())
  await page.waitForTimeout(60)
  const bodyAfterUndo = await page.evaluate(() => (window).__autoJadeStore.active_body.value)
  r.eq(bodyAfterUndo, bodyAfterImg, 'V-02 single-step undo removes ONLY the last attachment reference')
  r.check(bodyAfterUndo.includes('![diagram-2](./assets/diagram-2.png)'), 'V-02 undo preserves prior attachment ref')
  r.check(bodyAfterUndo.includes('![既有图](./assets/diagram.png "既有引用")'), 'V-02 undo preserves shared/existing ref')
  r.eq(fs.existsSync(path.join(ws, 'wiki', 'assets', 'report.txt')), true, 'V-02 undo NEVER deletes disk attachment')

  // ---- 4. V-01: Save As across directories previews relative path rewrites (cancel zero-write, then confirm) ----
  await page.evaluate(() => (window).__autoJadeStore.SaveAsPreview('archive/说明另存.md'))
  const rwDlg = page.getByRole('dialog')
  await rwDlg.getByText('另存为 · 相对资源路径改写预览').waitFor({ state: 'visible', timeout: 5000 })
  const rwText = await rwDlg.innerText()
  r.check(rwText.includes('../wiki/assets/arch-diagram.png'), 'V-01 Save As preview lists rewritten relative image path', rwText)
  await rwDlg.getByRole('button', { name: '取消（零写入）' }).click()
  await page.waitForTimeout(60)
  r.eq(fs.existsSync(path.join(ws, 'archive', '说明另存.md')), false, 'V-01 Save As preview cancel writes zero files')

  await page.evaluate(() => (window).__autoJadeStore.SaveAsPreview('archive/说明另存.md'))
  await rwDlg.getByRole('button', { name: '应用路径改写并另存' }).click()
  for (let i = 0; i < 60 && !fs.existsSync(path.join(ws, 'archive', '说明另存.md')); i++) await page.waitForTimeout(30)
  const savedAsText = fs.readFileSync(path.join(ws, 'archive', '说明另存.md'), 'utf8')
  r.check(savedAsText.includes('![系统架构](../wiki/assets/arch-diagram.png "图 1：系统架构示意")'), 'V-01 Save As confirmed rewrite updates path and keeps title', savedAsText)
  r.check(savedAsText.includes('![diagram-2](../wiki/assets/diagram-2.png)'), 'V-01 Save As confirmed rewrite updates newly inserted image path')
  r.eq(fs.readFileSync(path.join(ws, 'wiki', '说明.md'), 'utf8'), DOC_WIKI, 'V-01 Save As leaves original wiki/说明.md untouched')

  // ---- 5. V-03: Stale-tab switch before AssetConfirm -> Unreferenced Copy Notice (zero wrong-tab insert, file kept) ----
  await openAndWait('wiki/说明.md')
  await page.evaluate(({ b64, sha }) => (window).__autoJadeStore.AssetPrepare('late-copy.png', b64, sha, true), {
    b64: PURPLE_PNG.toString('base64'),
    sha: sha256(PURPLE_PNG),
  })
  await page.getByRole('dialog').getByText('插入附件 / 图片').waitFor({ state: 'visible', timeout: 5000 })
  // Simulate tab switch to dir_a/说明.md before confirming!
  const tabADocBefore = await page.evaluate(() => {
    const st = (window).__autoJadeStore
    const idx = st.tabs.value.findIndex((t) => t.path === 'dir_a/说明.md')
    st.TabActivate(idx)
    return st.tabs.value[idx].body
  })
  await page.evaluate(() => (window).__autoJadeStore.AssetConfirm())
  await page.getByText('检测到未引用附件副本').waitFor({ state: 'visible', timeout: 5000 })
  const unrefPath = await page.evaluate(() => (window).__autoJadeStore.asset_unreferenced_path.value)
  r.eq(unrefPath, 'wiki/assets/late-copy.png', 'V-03 stale-tab surfaces exact unreferenced copy path')
  r.eq(fs.existsSync(path.join(ws, 'wiki', 'assets', 'late-copy.png')), true, 'V-03 unreferenced copy is preserved on disk (never silently deleted)')
  const tabADocAfter = await page.evaluate(() => {
    const st = (window).__autoJadeStore
    const idx = st.tabs.value.findIndex((t) => t.path === 'dir_a/说明.md')
    return st.tabs.value[idx].body
  })
  r.eq(tabADocAfter, tabADocBefore, 'V-03 stale-tab NEVER inserts reference into switched tab dir_a/说明.md')
  r.eq(externalRequests.length, 0, 'V-03 zero external network requests across entire browser session')

  bodyWallMs = Math.round(t0() - bodyStart)
} finally {
  await browser.close()
  await session.stop()
}

r.finish({ wallMs: bodyWallMs })
