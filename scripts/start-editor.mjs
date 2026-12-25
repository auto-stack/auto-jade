#!/usr/bin/env node
// start-editor.mjs — 一键启动 AutoJade（PLAN-041 T-01）。
//
//   node scripts/start-editor.mjs --track av  [--workspace <dir>] [-- <auto run args>]
//   node scripts/start-editor.mjs --track vue [--workspace <dir>] [-- <auto run args>]
//
// 原生轨 = `auto run -r av`（ACE/AV 本地 Iced 窗，merged Rust 后端）。
// Vue 轨 = `auto run -r vue`（Vite 开发服务 + a2r 生成 Rust axum 后端）。
// 两条轨道都由 pac.at 的 `api: "rust"` 选择同一份生成 Rust 后端。
// 工作区优先级：--workspace > 调用方 AUTO_JADE_WORKSPACE > 复制第一方样例
// 工作区到隔离目录（源零污染）。

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const opt = (name) => {
  const i = args.indexOf(name)
  return i >= 0 ? args[i + 1] : undefined
}
const track = opt('--track') ?? 'av'
if (!['av', 'vue'].includes(track)) {
  console.error(`[start-editor] unknown --track ${track} (expected av|vue)`)
  process.exit(2)
}
const sep = args.indexOf('--')
const own = sep >= 0 ? args.slice(0, sep) : args
const extra = sep >= 0 ? args.slice(sep + 1) : []
const openFiles = []
for (let i = 0; i < own.length; i++) {
  if (own[i] === '--track' || own[i] === '--workspace') { i++; continue }
  if (own[i] === '--open' && own[i + 1]) { openFiles.push(path.resolve(own[++i])); continue }
  if (!own[i].startsWith('-')) openFiles.push(path.resolve(own[i]))
}

const SAMPLE = path.join(repoRoot, 'docs', 'releases', 'v0.1.0-rc', 'sample-workspace')
let workspace = opt('--workspace') ?? process.env.AUTO_JADE_WORKSPACE
const standalone = openFiles.length > 0 && !workspace
if (!workspace && !standalone) {
  workspace = path.join(repoRoot, 'e2e', '.runtime', 'editor-workspace')
  if (!fs.existsSync(workspace)) {
    if (!fs.existsSync(SAMPLE)) {
      console.error(`[start-editor] sample workspace missing: ${SAMPLE}`)
      process.exit(2)
    }
    fs.mkdirSync(path.dirname(workspace), { recursive: true })
    fs.cpSync(SAMPLE, workspace, { recursive: true })
    console.log(`[start-editor] copied sample workspace -> ${workspace}`)
  }
}

const autoExe = process.env.AUTO_EXE ?? 'auto'
const env = { ...process.env }
if (workspace) env.AUTO_JADE_WORKSPACE = workspace
else delete env.AUTO_JADE_WORKSPACE
if (standalone) env.AUTO_JADE_STANDALONE = '1'
if (openFiles.length > 0) env.AUTO_OPEN_PATHS = openFiles.join('\n')
if (process.env.AUTO_UI_TOOL_BIN) env.AUTO_UI_TOOL_BIN = process.env.AUTO_UI_TOOL_BIN
const child = spawn(autoExe, ['run', '-r', track, ...extra], {
  cwd: repoRoot,
  env,
  stdio: 'inherit',
})
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  process.exit(code ?? 1)
})
