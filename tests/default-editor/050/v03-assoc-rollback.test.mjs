// PLAN-050 · V-03 / AC-03 (isolated XDG account + cross-repo registry contract)
// — verifies per-extension (.md / .ad) opt-in, independent switching, rollback,
// and clean uninstall (both pre-associated and unassociated baselines) without
// touching real user desktop config, plus pac.at / apps.manifest / auto-explorer
// default-preservation alignment.
//
//   node tests/default-editor/050/v03-assoc-rollback.test.mjs
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { HERE, REPO, recorder, t0 } from './lib/recorder.mjs'

const r = recorder('050-v03-assoc-rollback')
const SCRIPT = path.join(REPO, 'scripts', 'file-assoc.mjs')
const RUNTIME = path.join(HERE, '.runtime', 'v03-assoc')
fs.rmSync(RUNTIME, { recursive: true, force: true })
fs.mkdirSync(RUNTIME, { recursive: true })

const realMimeapps = path.join(process.env.XDG_CONFIG_HOME || path.join(process.env.HOME || '', '.config'), 'mimeapps.list')
const realBefore = fs.existsSync(realMimeapps) ? fs.readFileSync(realMimeapps) : null

const runAssoc = (home, args) => {
  const res = spawnSync(process.execPath, [SCRIPT, '--home', home, ...args], { encoding: 'utf8' })
  if (res.status !== 0) {
    throw new Error(`file-assoc ${args.join(' ')} failed (${res.status}): ${res.stderr || res.stdout}`)
  }
  return JSON.parse(res.stdout)
}

const bodyStart = t0()

// 0. Guard: running without --home must refuse so real user config is never accidentally touched.
const noHome = spawnSync(process.execPath, [SCRIPT, 'status'], {
  env: { ...process.env, AUTO_JADE_ASSOC_HOME: '' },
  encoding: 'utf8',
})
r.eq(noHome.status, 2, 'guard: refuses to run without explicit --home')

// 1. Isolated home A: .md has pre-existing handler legacy-md.desktop; .ad is unassociated (none).
const homeA = path.join(RUNTIME, 'iso-home-a')
const appsDirA = path.join(homeA, 'share', 'applications')
const cfgDirA = path.join(homeA, 'config')
fs.mkdirSync(appsDirA, { recursive: true })
fs.mkdirSync(cfgDirA, { recursive: true })
fs.writeFileSync(
  path.join(appsDirA, 'legacy-md.desktop'),
  '[Desktop Entry]\nType=Application\nName=LegacyMd\nExec=/usr/bin/legacy-md %F\n',
  'utf8',
)
fs.writeFileSync(
  path.join(appsDirA, 'custom-other.desktop'),
  '[Desktop Entry]\nType=Application\nName=OtherEditor\nExec=/usr/bin/other-editor %F\n',
  'utf8',
)
fs.writeFileSync(
  path.join(cfgDirA, 'mimeapps.list'),
  '[Default Applications]\ntext/markdown=legacy-md.desktop\n',
  'utf8',
)

// 1a. Install candidate ONLY — must NOT change defaults!
const instA = runAssoc(homeA, ['install', '--exec', '/opt/auto-jade/auto-jade --open'])
r.eq(instA.defaults_changed, false, 'A install: does not hijack default handlers')
r.eq(instA.handlers['.md'], 'legacy-md.desktop', 'A install: .md keeps legacy-md.desktop')
r.eq(instA.handlers['.ad'], null, 'A install: .ad stays unassociated')
r.eq(fs.existsSync(instA.desktop_file), true, 'A install: auto-jade.desktop created in isolated home')
r.eq(fs.existsSync(instA.mime_xml), true, 'A install: text/x-autodown mime xml created')

// 1b. Opt-in .md ONLY -> .ad remains untouched (unassociated).
const optMd = runAssoc(homeA, ['opt-in', '--ext', '.md'])
r.eq(optMd.handler, 'auto-jade.desktop', 'A opt-in .md: .md routed to auto-jade.desktop')
r.eq(optMd.original, 'legacy-md.desktop', 'A opt-in .md: recorded original legacy-md.desktop')
r.eq(optMd.other_handler, null, 'A opt-in .md: .ad untouched (still unassociated)')
const dispMd1 = runAssoc(homeA, ['dispatch', '/tmp/中文 甲.md'])
r.eq(dispMd1.handler, 'auto-jade.desktop', 'A dispatch .md: routes to auto-jade.desktop')
r.eq(dispMd1.argv.at(-1), '/tmp/中文 甲.md', 'A dispatch .md: preserves CJK + space path')
const dispAd0 = runAssoc(homeA, ['dispatch', '/tmp/中文 乙.ad'])
r.eq(dispAd0.handler, null, 'A dispatch .ad before opt-in: remains unassociated')

// 1c. Rollback .md, then opt-in .ad ONLY -> .md restored, .ad routed to auto-jade.
const rbMd1 = runAssoc(homeA, ['rollback', '--ext', '.md'])
r.eq(rbMd1.handler, 'legacy-md.desktop', 'A rollback .md: restored to legacy-md.desktop')
const optAd = runAssoc(homeA, ['opt-in', '--ext', '.ad'])
r.eq(optAd.handler, 'auto-jade.desktop', 'A opt-in .ad: .ad routed to auto-jade.desktop')
r.eq(optAd.original, 'none', 'A opt-in .ad: recorded unassociated baseline (none)')
r.eq(optAd.other_handler, 'legacy-md.desktop', 'A opt-in .ad: .md untouched')
const dispAd1 = runAssoc(homeA, ['dispatch', '/tmp/中文 乙.ad'])
r.eq(dispAd1.handler, 'auto-jade.desktop', 'A dispatch .ad: routes to auto-jade.desktop')

// 1d. Opt-in both, then switch .md to another app -> .ad stays auto-jade!
runAssoc(homeA, ['opt-in', '--ext', '.md'])
const swMd = runAssoc(homeA, ['opt-in', '--ext', '.md', '--app', 'custom-other.desktop'])
r.eq(swMd.handler, 'custom-other.desktop', 'A switch .md: now custom-other.desktop')
r.eq(swMd.original, 'legacy-md.desktop', 'A switch .md: preserves true original baseline')
r.eq(swMd.other_handler, 'auto-jade.desktop', 'A switch .md: .ad still auto-jade.desktop')
r.eq(runAssoc(homeA, ['dispatch', '/tmp/中文 甲.md']).handler, 'custom-other.desktop', 'A dispatch .md: custom-other.desktop')

// 1e. Rollback .md alone -> restores legacy-md.desktop while .ad stays auto-jade.desktop.
const rbMd2 = runAssoc(homeA, ['rollback', '--ext', '.md'])
r.eq(rbMd2.handler, 'legacy-md.desktop', 'A rollback .md after switch: restores legacy-md.desktop')
r.eq(rbMd2.other_handler, 'auto-jade.desktop', 'A rollback .md: .ad untouched')

// 1f. Uninstall -> .ad restored to unassociated (null), .md stays legacy-md.desktop, candidate removed.
const unA = runAssoc(homeA, ['uninstall'])
r.eq(unA.handlers['.md'], 'legacy-md.desktop', 'A uninstall: .md remains legacy-md.desktop')
r.eq(unA.handlers['.ad'], null, 'A uninstall: .ad restored to unassociated (null)')
r.eq(unA.candidate_installed, false, 'A uninstall: auto-jade.desktop removed')
r.eq(runAssoc(homeA, ['dispatch', '/tmp/中文 甲.md']).handler, 'legacy-md.desktop', 'A post-uninstall dispatch .md: legacy-md.desktop')
r.eq(runAssoc(homeA, ['dispatch', '/tmp/中文 乙.ad']).handler, null, 'A post-uninstall dispatch .ad: unassociated')

// 2. Isolated home B: BOTH .md and .ad initially unassociated (no mimeapps.list).
const homeB = path.join(RUNTIME, 'iso-home-b')
runAssoc(homeB, ['install'])
runAssoc(homeB, ['opt-in', '--ext', '.md'])
runAssoc(homeB, ['opt-in', '--ext', '.ad'])
r.eq(runAssoc(homeB, ['query', '--ext', '.md']).handler, 'auto-jade.desktop', 'B both: .md -> auto-jade.desktop')
r.eq(runAssoc(homeB, ['query', '--ext', '.ad']).handler, 'auto-jade.desktop', 'B both: .ad -> auto-jade.desktop')
const unB = runAssoc(homeB, ['uninstall'])
r.eq(unB.handlers['.md'], null, 'B uninstall: .md restored to unassociated')
r.eq(unB.handlers['.ad'], null, 'B uninstall: .ad restored to unassociated')
r.eq(fs.existsSync(path.join(homeB, 'config', 'mimeapps.list')), false, 'B uninstall: empty mimeapps.list cleaned up')

// 3. Real user desktop config completely untouched!
const realAfter = fs.existsSync(realMimeapps) ? fs.readFileSync(realMimeapps) : null
r.eq(
  realBefore === null ? realAfter === null : realAfter !== null && Buffer.compare(realBefore, realAfter) === 0,
  true,
  'real user mimeapps.list completely untouched',
)

// 4. Cross-repo contract alignment: pac.at, auto-os/apps.manifest, auto-explorer/fs_util.at.
const pacSrc = fs.readFileSync(path.join(REPO, 'pac.at'), 'utf8')
r.check(/opens:\s*".md,\.ad"|opens:\s*"\.md,\.ad"/.test(pacSrc), 'auto-jade pac.at declares opens: ".md,.ad"')

const findSiblingRepo = (name) => {
  const direct = path.resolve(REPO, '..', name)
  if (fs.existsSync(direct)) return direct
  const rootCheckout = path.resolve(REPO, '..', '..', '..', name)
  if (fs.existsSync(rootCheckout)) return rootCheckout
  return direct
}

const osRepo = findSiblingRepo('auto-os')
const osManifestPath = path.join(osRepo, 'apps.manifest')
let osManifestRaw = fs.readFileSync(osManifestPath, 'utf8')
const osBranch = spawnSync('git', ['-C', osRepo, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).stdout?.trim()
if (osBranch && osBranch !== 'main') {
  const fromMain = spawnSync('git', ['-C', osRepo, 'show', 'main:apps.manifest'], { encoding: 'utf8' })
  if (fromMain.status === 0 && fromMain.stdout) osManifestRaw = fromMain.stdout
}
const osManifest = JSON.parse(osManifestRaw)
const jadeEntry = osManifest.apps.find((a) => a.id === 'jade-edit')
r.eq(jadeEntry?.repo, '../auto-jade', 'auto-os apps.manifest: jade-edit points to ../auto-jade')
r.eq(JSON.stringify(jadeEntry?.opens), JSON.stringify(['.md', '.ad']), 'auto-os apps.manifest: jade-edit declares opens [.md, .ad]')

const explorerFsUtil = fs.readFileSync(path.join(findSiblingRepo('auto-explorer'), 'src', 'front', 'components', 'fs_util.at'), 'utf8')
r.check(explorerFsUtil.includes('return "041-auto-edit"'), 'auto-explorer: preserves 041-auto-edit default handler')
r.check(explorerFsUtil.includes('pub fn app_for_ext_with('), 'auto-explorer: provides opt-in per-extension app_for_ext_with')

const wallMs = Math.round(t0() - bodyStart)
r.finish({ wallMs })
