#!/usr/bin/env node
// scripts/pub-service-bridge.mjs — PLAN-061 optional local `publishing.fpack/1` HTTP bridge
// wrapping `../auto-down/autodown/prototypes/publishing/host/publish.mjs` (or AUTO_PUB_CLI).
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

const args = process.argv.slice(2)
const portIdx = args.indexOf('--port')
const port = Number(portIdx >= 0 ? args[portIdx + 1] : (process.env.AUTO_PUB_BRIDGE_PORT ?? 9691))
const cliIdx = args.indexOf('--cli')
const cliPath = path.resolve(cliIdx >= 0 ? args[cliIdx + 1] : (process.env.AUTO_PUB_CLI ?? DEFAULT_CLI))

const readBody = (req) => new Promise((resolve) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
})

const sendJson = (res, status, obj) => {
  const txt = JSON.stringify(obj)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(txt)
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
      cli_path: cliPath,
    })
  }
  if (req.url === '/export' && req.method === 'POST') {
    const raw = await readBody(req)
    let body = {}
    try { body = JSON.parse(raw) } catch { return sendJson(res, 400, { ok: false, exit_code: 1, reason: 'invalid JSON body' }) }
    const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jade-pub-bridge-'))
    try {
      const cliArgs = [
        cliPath,
        '--source', String(body.source_file || ''),
        '--template', String(body.template || 'office_book'),
        '--paper', String(body.paper || 'a4'),
        '--columns', String(body.columns || 1),
        '--font-size', String(body.font_size || '11pt'),
        '--out', stageDir,
      ]
      const r = spawnSync(process.execPath, cliArgs, { encoding: 'utf8', timeout: 30000 })
      if (r.status !== 0) {
        return sendJson(res, 200, {
          ok: false,
          exit_code: r.status ?? 1,
          reason: 'AutoPub 原型编译失败',
          detail: (r.stderr || r.stdout || '').slice(-1000),
        })
      }
      const produced = path.join(stageDir, 'publication.pdf')
      if (!fs.existsSync(produced)) {
        return sendJson(res, 200, { ok: false, exit_code: 1, reason: '未找到生成的 publication.pdf' })
      }
      fs.mkdirSync(path.dirname(String(body.out_path)), { recursive: true })
      fs.copyFileSync(produced, String(body.out_path))
      return sendJson(res, 200, { ok: true, diagnostics: [] })
    } finally {
      fs.rmSync(stageDir, { recursive: true, force: true })
    }
  }
  sendJson(res, 404, { ok: false, reason: 'not found' })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`[pub-service-bridge] publishing.fpack/1 listening on http://127.0.0.1:${port} -> ${cliPath}`)
})
