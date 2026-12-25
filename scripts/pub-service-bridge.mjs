#!/usr/bin/env node
// scripts/pub-service-bridge.mjs — PLAN-061 optional local `publishing.fpack/1` HTTP bridge
// wrapping `../auto-down/autodown/prototypes/publishing/host/publish.mjs` (or AUTO_PUB_CLI).
//
// Security & correctness invariants (AC-01 / F-01):
//   - Independent strict request validation (body size limit, allowlisted template/paper/
//     columns/font_size, PDF-only format honesty, no `..` traversal, no `.ad`/`.md` overwrite,
//     no same-as-source overwrite, no leading-dash CLI flag injection).
//   - Stages input snapshot + read-only links to relative assets from `base_dir` inside an
//     isolated temp directory; NEVER modifies `source_file` or `base_dir`.
//   - Only creates `dirname(out_path)` and writes `out_path` after verified non-empty PDF output.
//
// Usage:
//   node scripts/pub-service-bridge.mjs [--port 9691] [--cli <path/to/publish.mjs>]
//   AUTO_JADE_PUB_PROVIDER=http://127.0.0.1:9691 auto run -r vue

import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_CLI = path.resolve(REPO, '..', 'auto-down', 'autodown', 'prototypes', 'publishing', 'host', 'publish.mjs')

const MAX_BODY_BYTES = 16 * 1024 * 1024
const VALID_TEMPLATES = new Set(['academic', 'office_book', 'press_book', 'news', 'lecture'])
const VALID_PAPERS = new Set(['a4', 'a5', 'iso-b5', 'us-letter'])
const VALID_FONT_SIZES = new Set(['10pt', '11pt', '12pt', '13pt', '14pt'])

const args = process.argv.slice(2)
const portIdx = args.indexOf('--port')
const port = Number(portIdx >= 0 ? args[portIdx + 1] : (process.env.AUTO_PUB_BRIDGE_PORT ?? 9691))
const cliIdx = args.indexOf('--cli')
const cliPath = path.resolve(cliIdx >= 0 ? args[cliIdx + 1] : (process.env.AUTO_PUB_CLI ?? DEFAULT_CLI))

const hasTraversal = (p) => String(p).replace(/\\/g, '/').split('/').some((seg) => seg.trim() === '..')
const isSourceDocExt = (p) => /\.(ad|md)$/i.test(String(p).trim())

const readBody = (req) => new Promise((resolve, reject) => {
  const chunks = []
  let total = 0
  let aborted = false
  req.on('data', (c) => {
    if (aborted) return
    total += c.length
    if (total > MAX_BODY_BYTES) {
      aborted = true
      reject(Object.assign(new Error('payload too large'), { code: 'PAYLOAD_TOO_LARGE' }))
      req.destroy()
      return
    }
    chunks.push(c)
  })
  req.on('end', () => {
    if (!aborted) resolve(Buffer.concat(chunks).toString('utf8'))
  })
  req.on('error', (err) => {
    if (!aborted) reject(err)
  })
})

const sendJson = (res, status, obj) => {
  const txt = JSON.stringify(obj)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(txt)
}

function stageRelativeAssets(baseDir, srcStageDir) {
  if (!baseDir || typeof baseDir !== 'string') return
  const cleanBase = baseDir.trim()
  if (!cleanBase || hasTraversal(cleanBase) || !fs.existsSync(cleanBase)) return
  let st
  try { st = fs.statSync(cleanBase) } catch { return }
  if (!st.isDirectory()) return
  for (const ent of fs.readdirSync(cleanBase, { withFileTypes: true })) {
    // Skip dotfiles, symlinks, and source documents to keep staging minimal and safe.
    if (ent.name.startsWith('.') || ent.isSymbolicLink()) continue
    if (ent.isFile() && isSourceDocExt(ent.name)) continue
    const from = path.join(cleanBase, ent.name)
    const to = path.join(srcStageDir, ent.name)
    if (fs.existsSync(to)) continue
    try {
      fs.symlinkSync(from, to, ent.isDirectory() ? 'dir' : 'file')
    } catch {
      try {
        if (ent.isDirectory()) fs.cpSync(from, to, { recursive: true })
        else if (ent.isFile()) fs.copyFileSync(from, to)
      } catch {}
    }
  }
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/status' || req.url === '/health') {
    const ok = fs.existsSync(cliPath)
    return sendJson(res, 200, {
      ok,
      capability: 'publishing',
      protocol: 'publishing.fpack/1',
      provider_id: 'auto-pub-bridge',
      provider_version: '0.1.0',
      formats: ['pdf'],
      cli_path: cliPath,
    })
  }
  if (req.url === '/export' && req.method === 'POST') {
    let raw = ''
    try {
      raw = await readBody(req)
    } catch (err) {
      if (err && err.code === 'PAYLOAD_TOO_LARGE') {
        return sendJson(res, 413, { ok: false, error: 'payload-too-large', exit_code: -1, reason: '请求体超过 16 MiB 上限' })
      }
      return sendJson(res, 400, { ok: false, error: 'read-error', exit_code: -1, reason: '读取请求体失败' })
    }
    let body = {}
    try {
      body = JSON.parse(raw)
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('expected object')
    } catch {
      return sendJson(res, 400, { ok: false, error: 'invalid-json', exit_code: -1, reason: '无效 JSON 请求体' })
    }

    // 1. Strict allowlist validation (zero writes on reject).
    const format = String(body.format ?? 'pdf').trim().toLowerCase()
    if (format !== 'pdf') {
      return sendJson(res, 200, {
        ok: false,
        error: 'unsupported-format',
        exit_code: -1,
        reason: 'pub-service-bridge 仅支持 PDF 输出',
        diagnostics: [{ code: 'unsupported-format', detail: `format=${format} is not supported by publish.mjs prototype` }],
      })
    }
    const template = String(body.template ?? 'office_book').trim()
    if (!VALID_TEMPLATES.has(template)) {
      return sendJson(res, 200, { ok: false, error: 'invalid-template', exit_code: -1, reason: `不支持的出版模板: ${template}` })
    }
    const paper = String(body.paper ?? 'a4').trim().toLowerCase()
    if (!VALID_PAPERS.has(paper)) {
      return sendJson(res, 200, { ok: false, error: 'invalid-paper', exit_code: -1, reason: `不支持的纸张规格: ${paper}` })
    }
    const columns = Number(body.columns ?? 1)
    if (!Number.isInteger(columns) || columns < 1 || columns > 3) {
      return sendJson(res, 200, { ok: false, error: 'invalid-columns', exit_code: -1, reason: '栏数必须在 1..3 之间' })
    }
    const fontSize = String(body.font_size ?? '11pt').trim().toLowerCase()
    if (!VALID_FONT_SIZES.has(fontSize)) {
      return sendJson(res, 200, { ok: false, error: 'invalid-font-size', exit_code: -1, reason: `不支持的正文字号: ${fontSize}` })
    }

    const sourceFile = typeof body.source_file === 'string' ? body.source_file.trim() : ''
    if (!sourceFile || sourceFile.startsWith('-') || hasTraversal(sourceFile) || !path.isAbsolute(sourceFile)) {
      return sendJson(res, 200, { ok: false, error: 'invalid-source-file', exit_code: -1, reason: 'source_file 必须为合法绝对路径' })
    }
    if (!fs.existsSync(sourceFile) || !fs.statSync(sourceFile).isFile()) {
      return sendJson(res, 200, { ok: false, error: 'source-not-found', exit_code: -1, reason: `源快照文件不存在: ${sourceFile}` })
    }

    const outPathRaw = typeof body.out_path === 'string' ? body.out_path.trim() : ''
    if (!outPathRaw || outPathRaw.startsWith('-') || hasTraversal(outPathRaw)) {
      return sendJson(res, 200, { ok: false, error: 'invalid-out-path', exit_code: -1, reason: 'out_path 不能为空且禁止包含 .. 路径穿越' })
    }
    if (isSourceDocExt(outPathRaw)) {
      return sendJson(res, 200, { ok: false, error: 'source-overwrite-forbidden', exit_code: -1, reason: 'out_path 禁止覆盖 .ad / .md 源文档' })
    }
    const outPathResolved = path.resolve(outPathRaw)
    const srcPathResolved = path.resolve(sourceFile)
    if (outPathResolved === srcPathResolved) {
      return sendJson(res, 200, { ok: false, error: 'source-overwrite-forbidden', exit_code: -1, reason: 'out_path 禁止与源文档路径相同' })
    }

    const baseDir = typeof body.base_dir === 'string' ? body.base_dir.trim() : ''
    if (baseDir && (baseDir.startsWith('-') || hasTraversal(baseDir))) {
      return sendJson(res, 200, { ok: false, error: 'invalid-base-dir', exit_code: -1, reason: 'base_dir 禁止包含 .. 路径穿越' })
    }

    // 2. Stage input snapshot + read-only links to base_dir relative assets in isolated stageDir.
    const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jade-pub-bridge-'))
    const srcStageDir = path.join(stageDir, 'src')
    const outStageDir = path.join(stageDir, 'out')
    try {
      fs.mkdirSync(srcStageDir, { recursive: true })
      fs.mkdirSync(outStageDir, { recursive: true })
      const srcExt = path.extname(sourceFile) || '.ad'
      const stagedSource = path.join(srcStageDir, `input${srcExt}`)
      fs.copyFileSync(sourceFile, stagedSource)
      stageRelativeAssets(baseDir, srcStageDir)

      const cliArgs = [
        cliPath,
        '--source', stagedSource,
        '--template', template,
        '--paper', paper,
        '--columns', String(columns),
        '--font-size', fontSize,
        '--out', outStageDir,
      ]
      const r = spawnSync(process.execPath, cliArgs, { encoding: 'utf8', timeout: 30000 })
      if (r.status !== 0) {
        return sendJson(res, 200, {
          ok: false,
          error: 'export-failed',
          exit_code: r.status ?? 1,
          reason: 'AutoPub 原型编译失败',
          detail: (r.stderr || r.stdout || '').slice(-1000),
        })
      }
      const produced = path.join(outStageDir, 'publication.pdf')
      if (!fs.existsSync(produced) || fs.statSync(produced).size <= 0) {
        return sendJson(res, 200, { ok: false, error: 'export-failed', exit_code: 1, reason: '未找到有效的 publication.pdf 输出' })
      }
      fs.mkdirSync(path.dirname(outPathResolved), { recursive: true })
      fs.copyFileSync(produced, outPathResolved)
      return sendJson(res, 200, { ok: true, diagnostics: [] })
    } finally {
      fs.rmSync(stageDir, { recursive: true, force: true })
    }
  }
  sendJson(res, 404, { ok: false, reason: 'not found' })
})

server.listen(port, '127.0.0.1', () => {
  const addr = server.address()
  const actualPort = typeof addr === 'object' && addr ? addr.port : port
  console.log(`[pub-service-bridge] publishing.fpack/1 listening on http://127.0.0.1:${actualPort} -> ${cliPath}`)
})
