// tests/default-editor/045/lib/av-session.mjs — one native (AV) AutoJade
// window per desktop case, on an isolated copy of a workspace.
//
// Booting the app is PREPARATION (compiling, linking and opening the window do
// not fit the 10 s case budget): `ensureAv()` boots a fresh window on a fresh
// isolated workspace — the case then only sends real keys — and the case
// closes it with `avDown()` when it is done. Nothing is reused: a window that
// already carries tabs, a preview or an expanded tree is not a known state.
//
// Needs: AUTO (auto CLI), AUTO_UI_TOOL_BIN, DISPLAY with an X server.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { HERE, REPO } from './recorder.mjs'

export const RUNTIME = path.join(HERE, '.runtime')
const SESSION = path.join(RUNTIME, 'av-session-045.json')
const DISPLAY = process.env.DISPLAY ?? ':99'
const TITLE = '玉简编辑'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export function windows() {
  const out = spawnSync('xwininfo', ['-root', '-tree'], { env: { ...process.env, DISPLAY }, encoding: 'utf8' })
  return (out.stdout ?? '').split('\n').filter((l) => l.includes(TITLE) && l.includes('("" "")')).map((l) => l.trim().split(' ')[0])
}
export const windowId = () => windows()[0] ?? null

const pidOfWindow = (w) => {
  const out = spawnSync('xprop', ['-id', w, '_NET_WM_PID'], { env: { ...process.env, DISPLAY }, encoding: 'utf8' })
  return Number((out.stdout ?? '').split(': ')[1]) || 0
}
const cmdOf = (pid) => (spawnSync('ps', ['-o', 'cmd=', '-p', String(pid)], { encoding: 'utf8' }).stdout ?? '').trim()

const ppidOf = (pid) => Number(spawnSync('ps', ['-o', 'ppid=', '-p', String(pid)], { encoding: 'utf8' }).stdout.trim()) || 0

/// Window-owning processes whose parent chain leads to `root`.
function ownedBy(root) {
  const out = []
  for (const wid of windows()) {
    const pid = pidOfWindow(wid)
    if (!pid) continue
    for (let p = pid, i = 0; p > 1 && i < 8; p = ppidOf(p), i++) {
      if (p === root) {
        out.push([pid, ppidOf(pid)])
        break
      }
    }
  }
  return out
}

function killTree(s) {
  // The UI tool owns the window and leads its own process group, so the
  // `auto` group alone does not reach it: stop the window's process and its
  // tool parent (only those descending from this session), then the group.
  for (const [pid, ppid] of ownedBy(s.pid)) {
    if (cmdOf(ppid).includes('auto-ui-tool')) {
      try {
        process.kill(ppid, 'SIGTERM')
      } catch {}
    }
    try {
      process.kill(pid, 'SIGTERM')
    } catch {}
  }
  try {
    process.kill(-s.pid, 'SIGTERM')
  } catch {}
  // The UI tool host outlives the `auto` process that started it (it reparents
  // to the user manager); stop the orphaned hosts of THIS tool binary.
  const bin = process.env.AUTO_UI_TOOL_BIN
  if (bin) {
    const pids = spawnSync('pgrep', ['-f', `${bin}$`], { encoding: 'utf8' })
    for (const pid of (pids.stdout ?? '').split('\n').filter(Boolean).map(Number)) {
      const parent = ppidOf(pid)
      const parentCmd = cmdOf(parent)
      if (parent === 1 || parentCmd.includes('systemd --user')) {
        try {
          process.kill(pid, 'SIGTERM')
        } catch {}
      }
    }
  }
}

export async function avDown() {
  if (!fs.existsSync(SESSION)) return
  const s = JSON.parse(fs.readFileSync(SESSION, 'utf8'))
  killTree(s)
  for (const till = Date.now() + 8000; Date.now() < till && windows().includes(s.window); ) await sleep(100)
  fs.rmSync(SESSION, { force: true })
}

/// `files`: [{ name, bytes }] written flat into <ws>/wiki, in this order.
/// `opts.ws`: boot again on an existing workspace (restart after a crash) —
/// nothing in it is touched.
export async function ensureAv(setId, files, opts = {}) {
  const want = files.map((f) => f.name).join('|')
  if (fs.existsSync(SESSION)) await avDown()
  for (let till = Date.now() + 8000; Date.now() < till && windows().length; ) {
    // a window of the previous session that was killed may still be mapped
    await sleep(100)
  }
  if (windowId()) {
    console.error(`[045] preparation missing: another AutoJade window is already on DISPLAY=${DISPLAY}; close it first`)
    process.exit(3)
  }
  const prep = Date.now()
  for (const env of ['AUTO', 'AUTO_UI_TOOL_BIN']) {
    if (!process.env[env]) {
      console.error(`[045] preparation missing: ${env} is not set (see tests/default-editor/045/README.md)`)
      process.exit(3)
    }
  }
  if (!windowId() && spawnSync('xdpyinfo', ['-display', DISPLAY]).status !== 0) {
    console.error(`[045] preparation missing: no X server on DISPLAY=${DISPLAY}`)
    process.exit(3)
  }
  const ws = opts.ws ?? path.join(RUNTIME, `av-ws-${setId}`)
  if (!opts.ws) fs.rmSync(ws, { recursive: true, force: true })
  fs.mkdirSync(path.join(ws, 'wiki'), { recursive: true })
  for (const f of files) fs.writeFileSync(path.join(ws, 'wiki', f.name), f.bytes)
  const log = path.join(RUNTIME, `av-${setId}.log`)
  const tail = () => fs.readFileSync(log, 'utf8').slice(-1500)
  let window = null
  let child = null
  for (let attempt = 1; attempt <= 2 && !window; attempt++) {
    const fd = fs.openSync(log, 'w')
    child = spawn(process.env.AUTO, ['run', '-r', 'av'], {
      cwd: REPO,
      detached: true,
      stdio: ['ignore', fd, fd],
      env: { ...process.env, DISPLAY, AUTO_JADE_WORKSPACE: ws },
    })
    fs.closeSync(fd)
    child.unref()
    for (const till = Date.now() + 90000; Date.now() < till; ) {
      if (child.exitCode !== null) break
      window = windowId()
      if (window) break
      await sleep(250)
    }
    if (!window) {
      killTree({ pid: child.pid })
      // Right after the backend was rebuilt (tools/prepare-backend.mjs) the
      // first boot refuses with this message; the next one succeeds.
      const rebuilt = tail().includes('assembly changed during the build')
      if (!rebuilt || attempt === 2) {
        console.error(`[045] preparation failed: the AV window did not open (log: ${path.relative(REPO, log)})`)
        console.error(tail())
        process.exit(3)
      }
      for (const till = Date.now() + 8000; Date.now() < till && windows().length; ) await sleep(200)
    }
  }
  await sleep(2500) // first layout settle; the first clicks right after the window appears get lost
  // A window of a previous session that has not gone yet must not be mistaken
  // for this one: exactly one AutoJade window may be on the display.
  const now = windows()
  if (now.length !== 1 || now[0] !== window) {
    try {
      process.kill(-child.pid, 'SIGTERM')
    } catch {}
    killTree({ pid: child.pid })
    console.error(`[045] preparation failed: ${now.length} AutoJade window(s) on DISPLAY=${DISPLAY}; close the others or wait for them to exit`)
    process.exit(3)
  }
  const s = { setId, files: want, names: files.map((f) => f.name), ws, pid: child.pid, window, log }
  fs.writeFileSync(SESSION, JSON.stringify(s))
  return { ...s, prepMs: Date.now() - prep }
}
