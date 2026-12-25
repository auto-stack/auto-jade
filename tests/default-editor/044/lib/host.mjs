// tests/default-editor/044/lib/host.mjs — the host's real Vue consumption
// path, headless: the generated EditorStore + API client, with `fetch`
// answered by an in-memory workspace. The backend's own transaction logic is
// checked against the compiled Rust server in the *-backend cases.
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { register } from 'node:module'
import { HERE, REPO } from './recorder.mjs'

export const GEN = process.env.AUTO_JADE_GEN ?? path.join(REPO, 'gen', 'front', 'vue')
const consoleBuf = []
export const consoleTrail = () => consoleBuf.slice()

export function installNatives() {
  const g = globalThis
  g.console_log = (...args) => consoleBuf.push(args.map((a) => String(a)).join(' '))
  g.console_lines = () => consoleBuf.join('\n')
  g.console_clear = () => { consoleBuf.length = 0 }
  g.file_basename = (p) => String(p).replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? ''
  g.dialog_open = () => ''
  g.dialog_save = () => g.__dialog_save ?? ''
  g.Process = { exit: () => { throw new Error('[044] Process.exit must not be reached in this case') } }
  g.__vmOnly = () => {}
  g.code_editor_cancel_anchor_reveal = () => {}
  g.code_editor_view_snapshot = () => ''
}

export async function loadStore() {
  if (!fs.existsSync(path.join(GEN, 'src', 'stores', 'useEditorStore.ts'))) {
    throw new Error(`preparation failure: generated Vue project missing at ${GEN} — run scripts/regen-vue.mjs first`)
  }
  installNatives()
  register(pathToFileURL(path.join(HERE, 'lib', 'alias-hook.mjs')).href)
  const mod = await import(pathToFileURL(path.join(GEN, 'src', 'stores', 'useEditorStore.ts')).href)
  return mod.createEditorStore()
}

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')

/** In-memory workspace with the same versioned envelope contract as the Rust helper. */
export function workspace(files = new Map()) {
  const calls = []
  const writeCalls = []
  const diskWrites = []
  const envVars = new Map()
  const draftSeq = new Map()
  const drafts = new Map() // doc -> { seq, body, orig, event }
  const faults = new Map() // route or 'write' -> envelope status line override
  let ino = 100
  const mk = (bytes, opts = {}) => {
    const n = opts.ino ?? ++ino
    const mtime = opts.mtimeMs ?? Date.now()
    return { bytes: Buffer.from(bytes), ino: n, mtimeMs: mtime, version: `v1-${n.toString(16)}-${bytes.length}-${Math.floor(mtime * 1e6)}-${hash(bytes)}` }
  }
  // seed entries are either Buffer or { bytes, undecodable }
  for (const [k, v] of files) {
    if (Buffer.isBuffer(v)) files.set(k, mk(v))
    else if (v && v.bytes) files.set(k, { ...mk(v.bytes), undecodable: v.undecodable === true })
  }
  const get = (p) => {
    let f = files.get(p)
    if (Buffer.isBuffer(f)) {
      f = mk(f)
      files.set(p, f)
    }
    return f
  }
  const json = (value) => ({ ok: true, json: async () => value })
  const WRITE_ROUTES = new Set(['write_source_versioned', 'write_wiki', 'create_page', 'delete_page', 'rename_page', 'linkify_page', 'set_page_meta', 'create_dir', 'move_page', 'delete_dir', 'rename_dir', 'move_dir', 'daily_note', 'trash_restore', 'trash_purge'])
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url, 'http://t')
    const route = u.pathname.replace('/api/', '')
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {}
    calls.push({ route, body })
    if (WRITE_ROUTES.has(route)) writeCalls.push({ route, body })
    const p = body.path ?? u.searchParams.get('path')
    const fault = faults.get(route)
    if (fault !== undefined) return json(fault)
    switch (route) {
      case 'exists': return json(get(p) !== undefined)
      case 'ws_root': return json('.')
      case 'env_str': return json(envVars.get(body.name ?? u.searchParams.get('name')) ?? '')
      case 'read_source': { const f = get(p); return json(f && !f.undecodable ? f.bytes.toString('utf8') : '') }
      case 'source_state': { const f = get(p); return json(!f ? 'not-found' : f.undecodable ? 'undecodable' : 'ok') }
      case 'read_wiki': return json('')
      case 'read_source_versioned': {
        const f = get(p)
        if (!f) return json(`not-found\n\nfile does not exist\n`)
        if (f.undecodable) return json(`undecodable\n${f.version}\nnot utf-8\n`)
        return json(`ok\n${f.version}\n\n${f.bytes.toString('utf8')}`)
      }
      case 'write_source_versioned': {
        const o = body
        const mode = o.mode
        if (faults.has('write')) return json(faults.get('write'))
        if (mode === 'create') {
          const cur = get(o.path)
          if (cur) return json(`exists\n${cur.version}\nexclusive create refused\n${cur.undecodable ? '' : cur.bytes.toString('utf8')}`)
          const n = mk(Buffer.from(o.body, 'utf8'))
          files.set(o.path, n)
          diskWrites.push({ path: o.path, mode })
          return json(`saved\n${n.version}\n\n`)
        }
        if (mode === 'replace') {
          const cur = get(o.path)
          if (!cur) return json(`missing\n\ntarget missing\n`)
          if (!o.expected_version) return json(`conflict\n${cur.version}\nexpected version required\n${cur.bytes.toString('utf8')}`)
          if (cur.version !== o.expected_version) return json(`conflict\n${cur.version}\ndisk version changed\n${cur.undecodable ? '' : cur.bytes.toString('utf8')}`)
          const next = Buffer.from(o.body, 'utf8')
          if (cur.bytes.equals(next)) return json(`no-change\n${cur.version}\n\n`)
          if (cur.readOnly) return json(`failed\n\nreadonly\n`)
          const n = mk(next)
          files.set(o.path, n)
          diskWrites.push({ path: o.path, mode })
          return json(`saved\n${n.version}\n\n`)
        }
        return json(`failed\n\ninvalid mode\n`)
      }
      case 'write_wiki': return json(false)
      case 'draft_begin': return json('1')
      case 'draft_alloc': {
        const id = 'doc-' + calls.filter((c) => c.route === 'draft_alloc').length
        draftSeq.set(id, 0)
        return json(id)
      }
      case 'draft_checkpoint': {
        const doc = body.doc_id ?? body.doc
        const seq = (draftSeq.get(doc) ?? 0) + 1
        draftSeq.set(doc, seq)
        drafts.set(doc, { seq, body: body.body ?? body.body_b64, orig: body.orig ?? body.orig_b64, event: 'checkpoint', erev: body.erev })
        return json(`ok:${seq}`)
      }
      case 'draft_settle': {
        const doc = body.doc_id ?? body.doc
        const cur = drafts.get(doc)
        if (cur) drafts.set(doc, { ...cur, event: body.event ?? 'settled' })
        return json('ok')
      }
      case 'draft_list': return json('')
      case 'draft_pending': return json('0')
      case 'draft_read': case 'draft_read_orig': return json('')
      default: throw new Error(`[044] unexpected API call in this case: ${route}`)
    }
  }
  return {
    files, calls, writeCalls, diskWrites, envVars, drafts, faults,
    setExternal(path, bytes, { keepStat = false } = {}) {
      const cur = get(path)
      if (!cur) throw new Error(`no file ${path}`)
      const next = Buffer.from(bytes)
      if (keepStat) {
        files.set(path, { ...cur, bytes: next, version: `v1-${cur.ino.toString(16)}-${next.length}-${Math.floor(cur.mtimeMs * 1e6)}-${hash(next)}` })
      } else {
        files.set(path, mk(next))
      }
    },
    remove(path) { files.delete(path) },
  }
}

export const settle = () => new Promise((r) => setTimeout(r, 0))
export async function run(fn) {
  const out = fn()
  if (out && typeof out.then === 'function') await out
  await settle()
  await settle()
  return out
}
