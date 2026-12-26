// tests/default-editor/076/lib/backend.mjs — launch compiled generated Rust backend (no implicit compile).
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from './recorder.mjs'

const WORKTREE_ROOT = path.resolve(REPO, '..')
const SIBLING_LANG = process.env.AUTO_JADE_LANG_ROOT ?? path.join(WORKTREE_ROOT, 'auto-lang')
const BACK_SRC = [
  'api.at', 'wsys.at', 'document_catalog.at', 'versioned_save.at',
  'drafts.at', 'lifecycle.at', 'ranges.at', 'xfer.at',
  'history.at', 'layout_prefs.at', 'publishing.at', 'base.at',
  'templates_bookmarks.at', 'ai_copilot.at', 'canvas.at', 'vault_health.at',
  'hybrid_search.at', 'tasks.at', 'pulse.at', 'migrate.at', 'flashcards.at',
  'snapshots.at', 'citations.at', 'autoquery.at', 'knowledge.at',
]
const SOURCE_MTIME = Math.max(...BACK_SRC.map((f) => fs.statSync(path.join(REPO, 'src/back', f)).mtimeMs))

export function findBackend() {
  if (process.env.AUTO_JADE_076_BACK_BIN && fs.existsSync(process.env.AUTO_JADE_076_BACK_BIN)) {
    return process.env.AUTO_JADE_076_BACK_BIN
  }
  const searchDirs = [
    path.join(WORKTREE_ROOT, 'target', 'debug'),
    path.join(SIBLING_LANG, 'target', 'debug'),
  ]
  const genConsumers = [
    path.join(WORKTREE_ROOT, 'target', 'generated-consumers'),
    path.join(SIBLING_LANG, 'target', 'generated-consumers'),
  ]
  for (const root of genConsumers) {
    if (!fs.existsSync(root)) continue
    for (const hash of fs.readdirSync(root)) {
      searchDirs.push(path.join(root, hash, 'debug'))
    }
  }
  const out = []
  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue
    for (const f of fs.readdirSync(dir)) {
      if (/^auto-jade-.*-back$/.test(f)) {
        const p = path.join(dir, f)
        const st = fs.statSync(p)
        if (st.isFile() && (st.mode & 0o111) !== 0) out.push({ p, mtimeMs: st.mtimeMs })
      }
    }
  }
  out.sort((a, b) => b.mtimeMs - a.mtimeMs)
  const newest = out[0]
  if (!newest || newest.mtimeMs < SOURCE_MTIME) return ''
  return newest.p
}

export const missing = (why, hint) => {
  console.error(`[076] preparation missing: ${why}`)
  if (hint) console.error(`  ${hint}`)
  process.exit(3)
}
