// tests/default-editor/043/lib/host.mjs — the host's REAL Vue consumption path,
// headless: the generated EditorStore composable plus the generated API client,
// with `fetch` answered by an in-memory workspace. The backend's own logic is
// not re-implemented here beyond what the store needs to run (it is checked
// against the generated Rust server by the backend case).
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { HERE, REPO } from './recorder.mjs'

export const GEN = process.env.AUTO_JADE_GEN ?? path.join(REPO, 'gen', 'front', 'vue')

// The runtime shims scripts/regen-vue.mjs installs for the Vue track
// (gen/front/vue/src/vm-natives.ts), reproduced for Node: console_* carry the
// host's console_log trail, the rest are the documented no-ops.
const consoleBuf = []
export const consoleTrail = () => consoleBuf.slice()
export function installNatives() {
  const g = globalThis
  g.console_log = (...args) => consoleBuf.push(args.map((a) => String(a)).join(' '))
  g.console_lines = () => consoleBuf.join('\n')
  g.console_clear = () => { consoleBuf.length = 0 }
  g.file_basename = (p) => String(p).replace(/\\/g, '/').split('/').filter(Boolean).pop() ?? ''
  g.dialog_open = () => ''
  g.dialog_save = () => ''
  g.Process = { exit: () => { throw new Error('[043] Process.exit must not be reached in these cases') } }
  g.__vmOnly = () => {}
  g.code_editor_cancel_anchor_reveal = () => {}
  g.code_editor_view_snapshot = () => ''
  g.code_editor_focus = () => {}
}

export async function loadStore() {
  if (!(await import('node:fs')).existsSync(path.join(GEN, 'src', 'stores', 'useEditorStore.ts'))) {
    throw new Error(`preparation failure: generated Vue project missing at ${GEN} — run scripts/regen-vue.mjs first`)
  }
  const hook = pathToFileURL(path.join(HERE, 'lib', 'alias-hook.mjs')).href
  installNatives()
  register(hook)
  const mod = await import(pathToFileURL(path.join(GEN, 'src', 'stores', 'useEditorStore.ts')).href)
  return mod.createEditorStore()
}
import { register } from 'node:module'

/** An in-memory workspace: Map<path, Buffer|{undecodable}>; records every API call. */
export function workspace(files = new Map()) {
  const calls = []
  const writes = []
  const json = (value) => ({ ok: true, json: async () => value })
  const WRITE_ROUTES = new Set(['write_wiki', 'create_page', 'delete_page', 'rename_page', 'linkify_page', 'set_page_meta', 'create_dir', 'move_page', 'delete_dir', 'rename_dir', 'move_dir', 'daily_note', 'trash_restore', 'trash_purge'])
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url, 'http://t')
    const route = u.pathname.replace('/api/', '')
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {}
    const call = { route, body }
    calls.push(call)
    if (WRITE_ROUTES.has(route)) writes.push(call)
    const p = body.path ?? u.searchParams.get('path')
    switch (route) {
      case 'exists': return json(files.has(p))
      case 'read_source': { const f = files.get(p); return json(f && !f.undecodable ? f.toString('utf8') : '') }
      case 'source_state': { const f = files.get(p); return json(!f ? 'not-found' : f.undecodable ? 'undecodable' : 'ok') }
      case 'read_source_versioned': {
        const f = files.get(p)
        if (!f) return json('not-found\n\nfile does not exist\n')
        if (f.undecodable) return json('undecodable\nv1-0-0-0-0\nnot utf-8\n')
        return json(`ok\nv1-1-${f.length}-1-0\n\n${f.toString('utf8')}`)
      }
      case 'read_wiki': throw new Error(`[043] the front must not read the body any more (${route})`)
      case 'ws_root': return json('.')
      case 'env_str': return json('')
      case 'draft_begin': return json('1')
      case 'draft_alloc': return json('doc-' + (calls.filter((c) => c.route === 'draft_alloc').length))
      case 'draft_checkpoint': return json('err:no-draft-store-in-headless-case')
      case 'draft_settle': return json('ok')
      case 'draft_list': return json('')
      case 'draft_pending': return json('0')
      case 'draft_read': case 'draft_read_orig': return json('')
      default: throw new Error(`[043] unexpected API call in this case: ${route}`)
    }
  }
  return { files, calls, writes }
}

export const settle = () => new Promise((r) => setTimeout(r, 0))
export async function run(fn) { const out = fn(); await settle(); await settle(); return out }
