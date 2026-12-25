#!/usr/bin/env node
// file-assoc.mjs — PLAN-050 T-03: 隔离 XDG 逐后缀文件关联、分派与回滚工具。
//
// 安全纪律：
//   - 默认要求显式 `--home <isolated-dir>`（或 `AUTO_JADE_ASSOC_HOME`），绝不
//     默认触碰真实用户的 ~/.local / ~/.config。
//   - `install` 仅注册候选打开方式（auto-jade.desktop + MIME 定义），绝不改写
//     当前默认程序。
//   - `.md`（text/markdown）与 `.ad`（text/x-autodown）完全分列：首次改写前
//     各自记录原处理器（或明确记录 `none` 未关联态）；切换、回退任一后缀均
//     不动另一后缀；`uninstall` 恢复所有受改后缀的原处理器或未关联态并清理
//     候选文件。
//
// 用法：
//   node scripts/file-assoc.mjs --home <dir> install [--exec <cmd>]
//   node scripts/file-assoc.mjs --home <dir> opt-in --ext .md|--ad [--app <desktop-id>]
//   node scripts/file-assoc.mjs --home <dir> rollback --ext .md|--ad
//   node scripts/file-assoc.mjs --home <dir> uninstall
//   node scripts/file-assoc.mjs --home <dir> query --ext .md|--ad
//   node scripts/file-assoc.mjs --home <dir> status
//   node scripts/file-assoc.mjs --home <dir> dispatch <file> [--run]

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const EXT_TO_MIME = {
  '.md': 'text/markdown',
  '.ad': 'text/x-autodown',
}
const CANDIDATE_DESKTOP = 'auto-jade.desktop'

function normExt(raw) {
  if (!raw) return ''
  const s = String(raw).trim().toLowerCase()
  const e = s.startsWith('.') ? s : `.${s}`
  return EXT_TO_MIME[e] ? e : ''
}

function parseArgs(argv) {
  const opts = { home: process.env.AUTO_JADE_ASSOC_HOME ?? '', allowReal: false, run: false }
  const pos = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--home' && argv[i + 1]) opts.home = argv[++i]
    else if (a === '--ext' && argv[i + 1]) opts.ext = argv[++i]
    else if (a === '--app' && argv[i + 1]) opts.app = argv[++i]
    else if (a === '--exec' && argv[i + 1]) opts.exec = argv[++i]
    else if (a === '--run') opts.run = true
    else if (a === '--allow-real-home') opts.allowReal = true
    else pos.push(a)
  }
  return { cmd: pos[0] ?? '', args: pos.slice(1), opts }
}

function pathsOf(home) {
  const root = path.resolve(home)
  const dataHome = path.join(root, 'share')
  const configHome = path.join(root, 'config')
  return {
    root,
    dataHome,
    configHome,
    appsDir: path.join(dataHome, 'applications'),
    mimePkgDir: path.join(dataHome, 'mime', 'packages'),
    desktopFile: path.join(dataHome, 'applications', CANDIDATE_DESKTOP),
    mimeXml: path.join(dataHome, 'mime', 'packages', 'auto-jade-autodown.xml'),
    mimeapps: path.join(configHome, 'mimeapps.list'),
    stateFile: path.join(configHome, 'auto-jade', 'assoc-state.json'),
  }
}

function readIni(filePath) {
  if (!fs.existsSync(filePath)) return { exists: false, sections: {} }
  const sections = {}
  let cur = ''
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const sec = /^\[(.+)\]$/.exec(line)
    if (sec) {
      cur = sec[1]
      if (!sections[cur]) sections[cur] = {}
      continue
    }
    const eq = line.indexOf('=')
    if (eq > 0 && cur) {
      sections[cur][line.slice(0, eq).trim()] = line.slice(eq + 1).trim()
    }
  }
  return { exists: true, sections }
}

function writeIni(filePath, sections) {
  const names = Object.keys(sections).filter((s) => Object.keys(sections[s]).length > 0)
  if (names.length === 0) {
    fs.rmSync(filePath, { force: true })
    return
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const lines = []
  for (const s of names) {
    lines.push(`[${s}]`)
    for (const [k, v] of Object.entries(sections[s])) {
      lines.push(`${k}=${v}`)
    }
    lines.push('')
  }
  fs.writeFileSync(filePath, lines.join('\n'), 'utf8')
}

function readState(p) {
  if (!fs.existsSync(p.stateFile)) {
    return {
      version: 1,
      mimeapps_existed_before: fs.existsSync(p.mimeapps),
      originals: {}, // ext -> string (desktop id) | 'none'
    }
  }
  return JSON.parse(fs.readFileSync(p.stateFile, 'utf8'))
}

function writeState(p, state) {
  fs.mkdirSync(path.dirname(p.stateFile), { recursive: true })
  fs.writeFileSync(p.stateFile, JSON.stringify(state, null, 2) + '\n', 'utf8')
}

function getDefaultHandler(p, ext) {
  const mime = EXT_TO_MIME[ext]
  const ini = readIni(p.mimeapps)
  const raw = ini.sections['Default Applications']?.[mime] ?? ''
  const first = raw.split(';').map((s) => s.trim()).filter(Boolean)[0] ?? ''
  return first || null
}

function setDefaultHandler(p, ext, desktopId) {
  const mime = EXT_TO_MIME[ext]
  const ini = readIni(p.mimeapps)
  if (!ini.sections['Default Applications']) ini.sections['Default Applications'] = {}
  if (desktopId && desktopId !== 'none') {
    ini.sections['Default Applications'][mime] = desktopId
  } else {
    delete ini.sections['Default Applications'][mime]
  }
  writeIni(p.mimeapps, ini.sections)
}

function bestEffortDbUpdate(p) {
  const env = { ...process.env, XDG_DATA_HOME: p.dataHome, XDG_CONFIG_HOME: p.configHome }
  try { spawnSync('update-desktop-database', [p.appsDir], { env, stdio: 'ignore' }) } catch {}
  try { spawnSync('update-mime-database', [path.join(p.dataHome, 'mime')], { env, stdio: 'ignore' }) } catch {}
}

function installCandidate(p, execCmd) {
  fs.mkdirSync(p.appsDir, { recursive: true })
  fs.mkdirSync(p.mimePkgDir, { recursive: true })
  const cmd = execCmd || `${process.execPath} ${path.join(REPO, 'scripts', 'start-editor.mjs')} --track av --open`
  const desktop = [
    '[Desktop Entry]',
    'Type=Application',
    'Name=AutoJade',
    'Name[zh_CN]=玉简编辑',
    'Comment=Standalone Markdown & AutoDown editor',
    `Exec=${cmd} %F`,
    'Terminal=false',
    'Categories=Utility;TextEditor;',
    'MimeType=text/markdown;text/x-autodown;',
    'NoDisplay=false',
    '',
  ].join('\n')
  fs.writeFileSync(p.desktopFile, desktop, 'utf8')
  const mimeXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">',
    '  <mime-type type="text/x-autodown">',
    '    <comment>AutoDown document</comment>',
    '    <sub-class-of type="text/plain"/>',
    '    <glob pattern="*.ad"/>',
    '  </mime-type>',
    '  <mime-type type="text/markdown">',
    '    <comment>Markdown document</comment>',
    '    <sub-class-of type="text/plain"/>',
    '    <glob pattern="*.md"/>',
    '  </mime-type>',
    '</mime-info>',
    '',
  ].join('\n')
  fs.writeFileSync(p.mimeXml, mimeXml, 'utf8')
  if (!fs.existsSync(p.stateFile)) {
    writeState(p, readState(p))
  }
  bestEffortDbUpdate(p)
  return {
    ok: true,
    action: 'install',
    desktop_file: p.desktopFile,
    mime_xml: p.mimeXml,
    defaults_changed: false,
    handlers: {
      '.md': getDefaultHandler(p, '.md'),
      '.ad': getDefaultHandler(p, '.ad'),
    },
  }
}

function optInExt(p, ext, appId) {
  const target = appId || CANDIDATE_DESKTOP
  const state = readState(p)
  if (!(ext in state.originals)) {
    const cur = getDefaultHandler(p, ext)
    state.originals[ext] = cur ?? 'none'
  }
  setDefaultHandler(p, ext, target)
  writeState(p, state)
  return {
    ok: true,
    action: 'opt-in',
    ext,
    mime: EXT_TO_MIME[ext],
    handler: getDefaultHandler(p, ext),
    original: state.originals[ext],
    other_ext: ext === '.md' ? '.ad' : '.md',
    other_handler: getDefaultHandler(p, ext === '.md' ? '.ad' : '.md'),
  }
}

function rollbackExt(p, ext) {
  const state = readState(p)
  const orig = state.originals[ext]
  if (orig === undefined) {
    return {
      ok: true,
      action: 'rollback',
      ext,
      unchanged: true,
      handler: getDefaultHandler(p, ext),
    }
  }
  setDefaultHandler(p, ext, orig === 'none' ? null : orig)
  delete state.originals[ext]
  writeState(p, state)
  return {
    ok: true,
    action: 'rollback',
    ext,
    restored_to: orig,
    handler: getDefaultHandler(p, ext),
    other_ext: ext === '.md' ? '.ad' : '.md',
    other_handler: getDefaultHandler(p, ext === '.md' ? '.ad' : '.md'),
  }
}

function uninstallAll(p) {
  const state = readState(p)
  const restored = {}
  for (const ext of Object.keys(state.originals)) {
    const orig = state.originals[ext]
    setDefaultHandler(p, ext, orig === 'none' ? null : orig)
    restored[ext] = orig
  }
  fs.rmSync(p.desktopFile, { force: true })
  fs.rmSync(p.mimeXml, { force: true })
  fs.rmSync(p.stateFile, { force: true })
  bestEffortDbUpdate(p)
  return {
    ok: true,
    action: 'uninstall',
    restored,
    handlers: {
      '.md': getDefaultHandler(p, '.md'),
      '.ad': getDefaultHandler(p, '.ad'),
    },
    candidate_installed: fs.existsSync(p.desktopFile),
  }
}

function queryExt(p, ext) {
  const state = readState(p)
  const handler = getDefaultHandler(p, ext)
  const desktopPath = handler ? path.join(p.appsDir, handler) : ''
  return {
    ext,
    mime: EXT_TO_MIME[ext],
    handler,
    desktop_exists: Boolean(desktopPath && fs.existsSync(desktopPath)),
    original: state.originals[ext] ?? null,
    candidate_installed: fs.existsSync(p.desktopFile),
  }
}

function parseDesktopExec(desktopPath) {
  if (!fs.existsSync(desktopPath)) return ''
  for (const line of fs.readFileSync(desktopPath, 'utf8').split(/\r?\n/)) {
    if (line.startsWith('Exec=')) return line.slice(5).trim()
  }
  return ''
}

function dispatchFile(p, filePath, shouldRun) {
  const ext = normExt(path.extname(filePath))
  if (!ext) {
    return { ok: false, error: `unsupported extension for ${filePath}` }
  }
  const handler = getDefaultHandler(p, ext)
  if (!handler) {
    return { ok: true, file: filePath, ext, mime: EXT_TO_MIME[ext], handler: null, dispatched: false }
  }
  const desktopPath = path.join(p.appsDir, handler)
  const execLine = parseDesktopExec(desktopPath)
  const tokens = execLine
    ? execLine
        .replace(/%[fFuU]/g, '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
    : []
  const argv = tokens.length > 0 ? [...tokens, filePath] : []
  let exitCode = null
  if (shouldRun && argv.length > 0) {
    const r = spawnSync(argv[0], argv.slice(1), {
      env: { ...process.env, XDG_DATA_HOME: p.dataHome, XDG_CONFIG_HOME: p.configHome },
      stdio: 'inherit',
    })
    exitCode = r.status
  }
  return {
    ok: true,
    file: filePath,
    ext,
    mime: EXT_TO_MIME[ext],
    handler,
    exec: execLine,
    argv,
    dispatched: true,
    exitCode,
  }
}

const { cmd, args, opts } = parseArgs(process.argv.slice(2))
if (!opts.home && !opts.allowReal) {
  console.error('[file-assoc] refusing to run without --home <isolated-dir> (use --allow-real-home to override)')
  process.exit(2)
}
const homeDir = opts.home || path.join(process.env.HOME || '.', '.local-auto-jade-assoc')
const p = pathsOf(homeDir)

let result
if (cmd === 'install') {
  result = installCandidate(p, opts.exec)
} else if (cmd === 'opt-in') {
  const ext = normExt(opts.ext)
  if (!ext) { console.error('[file-assoc] --ext must be .md or .ad'); process.exit(2) }
  result = optInExt(p, ext, opts.app)
} else if (cmd === 'rollback') {
  const ext = normExt(opts.ext)
  if (!ext) { console.error('[file-assoc] --ext must be .md or .ad'); process.exit(2) }
  result = rollbackExt(p, ext)
} else if (cmd === 'uninstall') {
  result = uninstallAll(p)
} else if (cmd === 'query') {
  const ext = normExt(opts.ext)
  if (!ext) { console.error('[file-assoc] --ext must be .md or .ad'); process.exit(2) }
  result = queryExt(p, ext)
} else if (cmd === 'status') {
  result = {
    home: p.root,
    candidate_installed: fs.existsSync(p.desktopFile),
    extensions: {
      '.md': queryExt(p, '.md'),
      '.ad': queryExt(p, '.ad'),
    },
  }
} else if (cmd === 'dispatch') {
  const target = args[0]
  if (!target) { console.error('[file-assoc] dispatch requires <file>'); process.exit(2) }
  result = dispatchFile(p, target, opts.run)
} else {
  console.error('[file-assoc] usage: file-assoc.mjs --home <dir> <install|opt-in|rollback|uninstall|query|status|dispatch>')
  process.exit(2)
}

console.log(JSON.stringify(result, null, 2))
process.exit(result.ok === false ? 1 : 0)
