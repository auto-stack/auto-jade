#!/usr/bin/env node
// serve-back.mjs — 应用后端独立 serve（vue e2e / 联调用；PLAN-041 换基）。
//
// 形态：spawn `auto-ui-tool serve-back <api.at> <port>`（a2r 生成 Rust axum
// 后端，不开窗；VM 入口已退役）+ fixture 隔离拷贝（源零污染）+ ws_root
// belt（AUTO_JADE_WORKSPACE 未生效即 fail-fast）。
//
// CLI：node scripts/serve-back.mjs [--port 8211] [--workspace <path>]
//（--workspace = 库 API workspace 参的 CLI 形态——多会话并行时私有
// 工作区，免默认 e2e/.runtime/workspace 互踩；缺省路径零变化。）
// 库：import { serveBackend } from './serve-back.mjs'

import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const AUTO_UI_TOOL =
  process.env.AUTO_UI_TOOL_BIN ??
  path.resolve(repoRoot, '..', 'auto-ui', 'target', 'debug', 'auto-ui-tool')
const FIXTURE_SOURCE =
  process.env.AUTO_JADE_FIXTURE ?? path.resolve(repoRoot, '..', 'auto-down', 'tmp', 'wiki-demo')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const normPath = (p) => p.replace(/^\\\\\?\\/, '').replace(/\\/g, '/').toLowerCase()

function killTree(child) {
  if (!child || child.exitCode !== null) return
  if (process.platform === 'win32') {
    try { spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }) } catch {
      try { child.kill() } catch {}
    }
  } else {
    try { process.kill(-child.pid, 'SIGTERM') } catch {
      try { child.kill('SIGTERM') } catch {}
    }
  }
}

export async function serveBackend({ port = 8211, workspace } = {}) {
  // workspace 覆盖（PLAN-033 probe_name_search 分臂隔离——缺省路径零变化：
  // e2e webServer 与既有探针不经本参）。
  const ws = workspace ?? path.join(repoRoot, 'e2e', '.runtime', 'workspace')
  if (!fs.existsSync(FIXTURE_SOURCE)) throw new Error(`[serve-back] fixture source missing: ${FIXTURE_SOURCE}`)
  fs.rmSync(ws, { recursive: true, force: true })
  fs.mkdirSync(path.dirname(ws), { recursive: true })
  fs.cpSync(FIXTURE_SOURCE, ws, { recursive: true })

  const apiAt = path.join(repoRoot, 'src', 'back', 'api.at')
  const child = spawn(AUTO_UI_TOOL, ['serve-back', apiAt, String(port)], {
    cwd: repoRoot,
    env: { ...process.env, AUTO_JADE_WORKSPACE: ws, AUTO_HTTP_PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: process.platform !== 'win32',
  })
  let out = ''
  child.stdout.on('data', (d) => (out += d))
  child.stderr.on('data', (d) => (out += d))

  const url = `http://127.0.0.1:${port}`
  const deadline = Date.now() + 30000
  for (;;) {
    if (child.exitCode !== null) throw new Error(`[serve-back] backend exited early (code ${child.exitCode}):\n${out.slice(-2000)}`)
    try {
      const res = await fetch(`${url}/api/ws_root`)
      if (res.ok) break
    } catch {}
    if (Date.now() > deadline) {
      killTree(child)
      throw new Error(`[serve-back] not reachable on ${url} in 30s\n${out.slice(-2000)}`)
    }
    await sleep(400)
  }

  // belt：ws_root 实际指向 fixture（AUTO_JADE_WORKSPACE 未生效即 fail-fast）。
  // 响应体 = JSON 编码字符串（含转义反斜杠）——JSON.parse 解包后再比。
  const belt = await fetch(`${url}/api/ws_root`)
  const beltText = JSON.parse(await belt.text())
  if (!normPath(beltText).includes(normPath(ws))) {
    killTree(child)
    throw new Error(`[serve-back] ws_root mismatch: got "${beltText}" want prefix "${ws}"（AUTO_JADE_WORKSPACE 未生效？）`)
  }

  return {
    url,
    workspace: ws,
    child,
    log: () => out,
    stop: async () => {
      killTree(child)
      await sleep(400)
    },
  }
}

// ---- CLI ----
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const i = args.indexOf('--port')
  const port = Number(i >= 0 ? args[i + 1] : 8211)
  const wi = args.indexOf('--workspace')
  const back = await serveBackend({ port, workspace: wi >= 0 ? args[wi + 1] : undefined })
  console.log(`[serve-back] Rust backend up: ${back.url}/api/ws_root -> ok`)
  console.log(`[serve-back] workspace: ${back.workspace}`)
  console.log('[serve-back] Ctrl+C to stop')
  back.child.on('exit', (code) => {
    console.log(`[serve-back] backend exited (code ${code})`)
    process.exit(0)
  })
}
