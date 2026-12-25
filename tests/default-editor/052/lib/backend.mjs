// tests/default-editor/052/lib/backend.mjs — locate prebuilt generated Rust backend
// and create isolated workspaces for PLAN-052 cases.
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from './recorder.mjs'

const SIBLING_LANG = process.env.AUTO_JADE_LANG_ROOT ?? path.resolve(REPO, '..', 'auto-lang')
const BACK_SRC = ['api.at', 'wsys.at', 'document_catalog.at', 'versioned_save.at', 'drafts.at', 'lifecycle.at', 'ranges.at', 'xfer.at']
const SOURCE_MTIME = Math.max(...BACK_SRC.map((f) => fs.statSync(path.join(REPO, 'src/back', f)).mtimeMs))

export function findBackend() {
  if (process.env.AUTO_JADE_052_BACK_BIN) return process.env.AUTO_JADE_052_BACK_BIN
  const out = []
  const scanDir = (dir) => {
    if (!fs.existsSync(dir)) return
    for (const f of fs.readdirSync(dir)) {
      if (/^auto-jade-.*-back$/.test(f)) {
        const p = path.join(dir, f)
        const st = fs.statSync(p)
        if (st.isFile() && (st.mode & 0o111) !== 0) out.push({ p, mtimeMs: st.mtimeMs })
      }
    }
  }
  scanDir(path.resolve(REPO, '..', 'target', 'debug'))
  scanDir(path.join(REPO, 'rust-workspace', 'target', 'debug'))
  const rwDir = path.join(REPO, 'rust-workspace')
  if (fs.existsSync(rwDir)) {
    for (const ent of fs.readdirSync(rwDir)) {
      scanDir(path.join(rwDir, ent, 'bin', 'debug'))
    }
  }
  const roots = [
    path.resolve(REPO, '..', 'target', 'generated-consumers'),
    path.join(SIBLING_LANG, 'target', 'generated-consumers'),
  ]
  for (const root of roots) {
    if (!fs.existsSync(root)) continue
    for (const hash of fs.readdirSync(root)) {
      scanDir(path.join(root, hash, 'debug'))
    }
  }
  out.sort((a, b) => b.mtimeMs - a.mtimeMs)
  const newest = out[0]
  if (!newest || newest.mtimeMs < SOURCE_MTIME) return ''
  return newest.p
}

export const missing = (why, hint) => {
  console.error(`[052] preparation missing: ${why}`)
  if (hint) console.error(`  ${hint}`)
  process.exit(3)
}

export function makeWorkspace(dir, files) {
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  for (const { rel, bytes } of files) {
    const p = path.join(dir, rel)
    fs.mkdirSync(path.dirname(p), { recursive: true })
    fs.writeFileSync(p, bytes)
  }
  return dir
}
