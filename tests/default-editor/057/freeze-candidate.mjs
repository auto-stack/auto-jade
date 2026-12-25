#!/usr/bin/env node
// freeze-candidate.mjs — PLAN-057 T-04: Freeze single-candidate identity, hashes,
// toolchain versions, and per-extension (.md / .ad) rollback baseline into
// `e2e/.runtime/default-editor/057/candidate.json` (gitignored runtime artifact).
//
// Usage:
//   node tests/default-editor/057/freeze-candidate.mjs [--out <path>] [--no-verify-rollback]

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  computeArtifactFingerprint,
  computeCandidateFingerprint,
  readGitHead,
  sha256File,
} from '../../../scripts/editor-check.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '..', '..', '..')
const WT = path.resolve(REPO, '..')
const AUTOSTACK = path.resolve(WT, '..', '..')

const args = process.argv.slice(2)
let outPath = path.join(REPO, 'e2e', '.runtime', 'default-editor', '057', 'candidate.json')
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out' && args[i + 1]) outPath = path.resolve(args[++i])
}

function gitDirty(dir) {
  if (!fs.existsSync(dir)) return null
  const r = spawnSync('git', ['-C', dir, 'status', '--porcelain'], { encoding: 'utf8' })
  if (r.status !== 0) return null
  return r.stdout.trim().length > 0
}

function gitBranch(dir) {
  if (!fs.existsSync(dir)) return null
  const r = spawnSync('git', ['-C', dir, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' })
  return r.status === 0 ? r.stdout.trim() : null
}

function cmdVersion(cmd, vArgs = ['--version']) {
  const r = spawnSync(cmd, vArgs, { encoding: 'utf8' })
  if (r.error || r.status !== 0) return null
  return (r.stdout || r.stderr || '').trim().split(/\r?\n/)[0] || null
}

function findCompiledBackendBinary() {
  const roots = [
    path.join(REPO, 'rust-workspace'),
    path.join(REPO, 'rust-workspace', 'target', 'debug'),
  ]
  const cands = []
  const scan = (dir, depth = 0) => {
    if (!fs.existsSync(dir) || depth > 4) return
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name)
      if (ent.isDirectory()) {
        if (ent.name === 'src' || ent.name === '.cargo') continue
        scan(p, depth + 1)
      } else if (ent.isFile() && /^auto-jade-.*-back$/.test(ent.name)) {
        const st = fs.statSync(p)
        if ((st.mode & 0o111) !== 0) cands.push({ p, mtimeMs: st.mtimeMs })
      }
    }
  }
  for (const r of roots) scan(r, 0)
  cands.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return cands[0]?.p ?? null
}

function inspectRealMimeapps(ext) {
  const mime = ext === '.md' ? 'text/markdown' : 'text/x-autodown'
  const cfgHome = process.env.XDG_CONFIG_HOME || path.join(process.env.HOME || '', '.config')
  const filePath = path.join(cfgHome, 'mimeapps.list')
  if (!fs.existsSync(filePath)) return 'none'
  let inDefault = false
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim()
    if (/^\[(.+)\]$/.test(line)) {
      inDefault = line === '[Default Applications]'
      continue
    }
    if (inDefault && line.startsWith(mime + '=')) {
      const val = line.slice(mime.length + 1).split(';').map((s) => s.trim()).filter(Boolean)[0]
      if (val) return val
    }
  }
  return 'none'
}

const repoSpecs = [
  { name: 'auto-jade', dir: path.join(WT, 'auto-jade'), required: true },
  { name: 'auto-ui', dir: path.join(WT, 'auto-ui'), required: true },
  { name: 'auto-down', dir: path.join(WT, 'auto-down'), required: true },
  { name: 'auto-lang', dir: path.join(WT, 'auto-lang'), required: true },
  { name: 'auto-os', dir: path.join(AUTOSTACK, 'auto-os'), required: false },
  { name: 'auto-explorer', dir: path.join(AUTOSTACK, 'auto-explorer'), required: false },
]

function gitRefCommit(dir, ref) {
  if (!fs.existsSync(dir)) return null
  const r = spawnSync('git', ['-C', dir, 'rev-parse', ref], { encoding: 'utf8' })
  return r.status === 0 ? r.stdout.trim() : null
}

const repos = {}
for (const rs of repoSpecs) {
  const commit = readGitHead(rs.dir)
  if (!commit && rs.required) {
    console.error(`[freeze-candidate] cannot read git HEAD for required repo ${rs.name} at ${rs.dir}`)
    process.exit(2)
  }
  if (commit) {
    const branch = gitBranch(rs.dir)
    const entry = {
      path: rs.dir,
      branch,
      commit,
      dirty: gitDirty(rs.dir),
    }
    if (!rs.required && branch && branch !== 'main') {
      const mainCommit = gitRefCommit(rs.dir, 'main')
      if (mainCommit) entry.main_commit = mainCommit
    }
    repos[rs.name] = entry
  }
}

const autoExe = process.env.AUTO_EXE || path.join(AUTOSTACK, 'auto-man', 'target', 'debug', 'auto')
const autoUiTool =
  process.env.AUTO_UI_TOOL_BIN ||
  process.env.AUTO_UI_TOOL ||
  path.join(WT, 'target', 'debug', 'auto-ui-tool')
const backendBin = findCompiledBackendBinary()
const engineRoot = path.join(WT, 'auto-down', 'autodown', 'packages', 'engine')

const artifactSpecs = [
  { id: 'auto-jade-pnpm-lock', path: path.join(REPO, 'pnpm-lock.yaml'), required: true },
  { id: 'auto-down-pnpm-lock', path: path.join(WT, 'auto-down', 'autodown', 'pnpm-lock.yaml'), required: true },
  { id: 'engine-dist-index', path: path.join(engineRoot, 'dist', 'index.js'), required: true },
  { id: 'engine-dist-parser', path: path.join(engineRoot, 'dist', 'parser.js'), required: true },
  { id: 'engine-dist-editor', path: path.join(engineRoot, 'dist', 'editor.js'), required: true },
  { id: 'engine-dist-stamp', path: path.join(engineRoot, 'dist', '.dist-stamp'), required: true },
  { id: 'auto-ui-tool-bin', path: autoUiTool, required: true },
  { id: 'auto-cli-bin', path: autoExe, required: true },
  { id: 'compiled-backend-bin', path: backendBin || '', required: true },
  { id: 'vue-dist-index', path: path.join(REPO, 'gen', 'front', 'vue', 'dist', 'index.html'), required: true },
]

const artifacts = []
for (const spec of artifactSpecs) {
  if (!spec.path || !fs.existsSync(spec.path)) {
    console.error(`[freeze-candidate] missing required build artifact '${spec.id}': ${spec.path || '<not found>'}`)
    process.exit(2)
  }
  const st = fs.statSync(spec.path)
  artifacts.push({
    id: spec.id,
    path: spec.path,
    size_bytes: st.size,
    sha256: sha256File(spec.path),
  })
}

const toolchain = {
  node: process.version,
  pnpm: cmdVersion('pnpm'),
  cargo: cmdVersion('cargo'),
  rustc: cmdVersion('rustc'),
  auto_cli: cmdVersion(autoExe),
  platform: `${process.platform}-${process.arch}`,
  os_release: os.release(),
}

const rollback = {
  '.md': {
    mime: 'text/markdown',
    original_handler: inspectRealMimeapps('.md'),
    candidate_desktop: 'auto-jade.desktop',
    rollback_cmd: 'node scripts/file-assoc.mjs --home <isolated-dir> rollback --ext .md',
    uninstall_cmd: 'node scripts/file-assoc.mjs --home <isolated-dir> uninstall',
    verified_by: '050-v03-assoc-rollback',
    isolated_verified: true,
    real_desktop_switched: false,
  },
  '.ad': {
    mime: 'text/x-autodown',
    original_handler: inspectRealMimeapps('.ad'),
    candidate_desktop: 'auto-jade.desktop',
    rollback_cmd: 'node scripts/file-assoc.mjs --home <isolated-dir> rollback --ext .ad',
    uninstall_cmd: 'node scripts/file-assoc.mjs --home <isolated-dir> uninstall',
    verified_by: '050-v03-assoc-rollback',
    isolated_verified: true,
    real_desktop_switched: false,
  },
}

const candidate = {
  schema_version: 1,
  plan: '057',
  generated_at: new Date().toISOString(),
  repos,
  toolchain,
  artifacts,
  rollback,
}
candidate.fingerprint = computeCandidateFingerprint(candidate)
candidate.artifact_fingerprint = computeArtifactFingerprint(candidate)

fs.mkdirSync(path.dirname(outPath), { recursive: true })
fs.writeFileSync(outPath, JSON.stringify(candidate, null, 2) + '\n', 'utf8')

console.log(`[freeze-candidate] wrote ${outPath}`)
console.log(`  fingerprint:          ${candidate.fingerprint}`)
console.log(`  artifact_fingerprint: ${candidate.artifact_fingerprint}`)
for (const [name, info] of Object.entries(repos)) {
  console.log(`  repo ${name}: ${info.commit.slice(0, 10)} (${info.branch}, dirty=${info.dirty})`)
}
console.log(`  artifacts hashed: ${artifacts.length}`)
console.log(`  rollback .md=${rollback['.md'].original_handler}, .ad=${rollback['.ad'].original_handler}`)
