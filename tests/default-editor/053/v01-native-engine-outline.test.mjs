// PLAN-053 · V-01/V-03 (native core + @autodown/engine dist)
// Verifies:
// 1. auto-ui-runtime Rust `plan053_` unit tests: read-only view allows selection + Ctrl+C copy,
//    blocks typing/Backspace/Delete/Enter/Ctrl+V/Ctrl+X/Ctrl+Z/IME with zero text or revision mutation,
//    and cross-block drag + Ctrl+A copy in read-only mode.
// 2. @autodown/engine dist/editor.js `extractDocumentOutline` & `resolveAnchorTargets`:
//    skipped levels (H1 -> H3 without fake H2), duplicate headings with line & parent context,
//    pseudo-headings excluded in fenced/indented code, YAML frontmatter, math, mermaid,
//    explicit {#id}/^anchor priority, ambiguous candidates, missing anchor, and CRLF/BOM/CJK/emoji offsets.
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { recorder, REPO, t0 } from './lib/recorder.mjs'

const r = recorder('053-v01-native-engine-outline')
const body = t0()

// ---- Part 1: auto-ui-runtime Rust plan053_ read-only selection/copy/zero-write tests ----
const autoUiDir = path.resolve(REPO, '..', 'auto-ui')
const targetDir = process.env.CARGO_TARGET_DIR || path.resolve(REPO, '..', 'target')

function findPrebuiltRuntimeTestBin() {
  const roots = [
    path.join(targetDir, 'debug', 'deps'),
    path.join(targetDir, 'debug', 'build', 'auto-ui-runtime'),
  ]
  const found = []
  const scan = (dir, depth = 0) => {
    if (depth > 4 || !fs.existsSync(dir)) return
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name)
      if (ent.isDirectory()) scan(p, depth + 1)
      else if (ent.isFile() && /^auto_ui_runtime-[0-9a-f]+$/.test(ent.name)) {
        const st = fs.statSync(p)
        if ((st.mode & 0o111) !== 0) found.push({ p, mtimeMs: st.mtimeMs })
      }
    }
  }
  for (const d of roots) scan(d, 0)
  found.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return found[0]?.p ?? ''
}

const prebuiltBin = findPrebuiltRuntimeTestBin()
const cargo = prebuiltBin
  ? spawnSync(prebuiltBin, ['plan053_', '--nocapture'], {
      cwd: autoUiDir,
      env: process.env,
      encoding: 'utf8',
    })
  : spawnSync(
      'cargo',
      [
        'test',
        '-p', 'auto-ui-runtime',
        '--features', 'autodown',
        '--lib',
        '--',
        'plan053_',
        '--nocapture',
      ],
      {
        cwd: autoUiDir,
        env: { ...process.env, CARGO_TARGET_DIR: targetDir, CARGO_BUILD_JOBS: '5' },
        encoding: 'utf8',
      },
    )
const out = `${cargo.stdout || ''}\n${cargo.stderr || ''}`
r.eq(cargo.status, 0, 'cargo test plan053_ exited 0')
r.check(out.includes('plan053_readonly_view_allows_selection_and_copy ... ok'), 'Rust test: readonly view allows selection & copy')
r.check(out.includes('plan053_readonly_view_blocks_all_mutations_and_ime ... ok'), 'Rust test: readonly view blocks all mutations & IME')
r.check(out.includes('plan053_readonly_mode_cross_block_drag_and_ctrl_a_copy ... ok'), 'Rust test: readonly mode cross-block drag & Ctrl+A copy')

// ---- Part 2: @autodown/engine dist/editor.js extractDocumentOutline & resolveAnchorTargets ----
const engineEditorUrl = pathToFileURL(
  path.resolve(REPO, '..', 'auto-down', 'autodown', 'packages', 'engine', 'dist', 'editor.js'),
).href
const eng = await import(engineEditorUrl)

r.check(typeof eng.extractDocumentOutline === 'function', 'dist exports extractDocumentOutline')
r.check(typeof eng.resolveAnchorTargets === 'function', 'dist exports resolveAnchorTargets')

const SAMPLE = [
  '---',
  'title: Frontmatter',
  '# Fake YAML Heading',
  '---',
  '',
  '# 1. 概述',
  '',
  '### 1.1 跳级标题',
  '',
  '```md',
  '# Fake Backtick Fence',
  '## Fake Anchor ^fence-anc',
  '```',
  '',
  '~~~txt',
  '# Fake Tilde Fence',
  '~~~',
  '',
  '    # Fake 4-Space Indented Heading',
  '\t## Fake Tab Indented Heading',
  '',
  '$$',
  '# Fake Math Heading',
  '$$',
  '',
  '```mermaid',
  '# Fake Mermaid Heading',
  '```',
  '',
  '普通段落里的 #标签 不是标题',
  '',
  '## 2. 核心需求',
  '',
  '### 示例',
  '第一处示例正文',
  '',
  '## 3. 架构方案 {#arch-sec}',
  '重要说明段落 ^blk-arch',
  '',
  '### 示例',
  '第二处示例正文 ^dup-second',
].join('\n')

const outline = eng.extractDocumentOutline(SAMPLE, 'ad', 9)
r.eq(outline.revision, 9, 'outline carries exact revision')
r.eq(outline.locatable, true, 'outline locatable=true')
r.eq(outline.headings.length, 6, 'extracts exactly 6 real headings (skips all pseudo-headings)')
r.eq(outline.headings.map((h) => h.level).join(','), '1,3,2,3,2,3', 'preserves skipped level H1->H3 without inventing H2')
r.eq(outline.headings[1].parentIndex, 0, 'skipped H3 parentIndex points directly to H1')
r.eq(outline.headings[1].parentTitle, '1. 概述', 'skipped H3 parentTitle is 1. 概述')
r.eq(outline.headings[4].text, '3. 架构方案', 'cleans {#arch-sec} from display text without mutating source')
r.eq(outline.headings[4].explicitAnchor, 'arch-sec', 'captures explicit {#arch-sec}')
r.eq(
  SAMPLE.slice(outline.headings[4].unitStart, outline.headings[4].unitEnd),
  '## 3. 架构方案 {#arch-sec}',
  'raw source untouched and unitStart..unitEnd slices exact heading line',
)

const dups = outline.headings.filter((h) => h.text === '示例')
r.eq(dups.length, 2, 'keeps both duplicate headings as distinct entries')
r.eq(dups[0].line, 34, 'first duplicate heading line = 34')
r.eq(dups[0].parentTitle, '2. 核心需求', 'first duplicate parent = 2. 核心需求')
r.eq(dups[0].duplicateTotal, 2, 'first duplicateTotal = 2')
r.eq(dups[1].line, 40, 'second duplicate heading line = 40')
r.eq(dups[1].parentTitle, '3. 架构方案', 'second duplicate parent = 3. 架构方案')
r.eq(dups[1].duplicateIndex, 2, 'second duplicateIndex = 2')

r.eq(outline.blockAnchors.length, 2, 'extracts 2 block-level ^anchors outside code blocks')
r.eq(outline.blockAnchors[0].anchor, 'blk-arch', 'first block anchor = blk-arch')
r.eq(outline.blockAnchors[0].sectionTitle, '3. 架构方案', 'block anchor carries section context')

// Resolution: explicit priority, unique heading, ambiguous duplicates, block anchor, missing
const rExp = eng.resolveAnchorTargets(outline, '#arch-sec')
r.eq(rExp.status, 'unique', 'explicit {#arch-sec} resolves uniquely')
r.eq(rExp.matchKind, 'explicit', 'explicit matchKind=explicit')
r.eq(rExp.target.line, 37, 'explicit target line = 37')

const rBlk = eng.resolveAnchorTargets(outline, '^blk-arch')
r.eq(rBlk.status, 'unique', 'block ^blk-arch resolves uniquely')
r.eq(rBlk.target.kind, 'block', 'block anchor kind=block')
r.eq(rBlk.target.line, 38, 'block anchor line = 38')

const rUniq = eng.resolveAnchorTargets(outline, '1.1 跳级标题')
r.eq(rUniq.status, 'unique', 'unique readable heading resolves uniquely')
r.eq(rUniq.matchKind, 'heading', 'readable heading matchKind=heading')
r.eq(rUniq.target.line, 8, 'unique heading line = 8')

const rAmb = eng.resolveAnchorTargets(outline, '示例')
r.eq(rAmb.status, 'ambiguous', 'duplicate heading resolves as ambiguous')
r.eq(rAmb.candidates.length, 2, 'ambiguous resolution returns both candidates')
r.eq(rAmb.candidates[0].context, '2. 核心需求', 'candidate 1 carries parent context')
r.eq(rAmb.candidates[1].context, '3. 架构方案', 'candidate 2 carries parent context')

const rMiss = eng.resolveAnchorTargets(outline, 'does-not-exist')
r.eq(rMiss.status, 'missing', 'unknown anchor resolves as missing')
r.eq(rMiss.target, null, 'missing anchor target is null')

// Explicit anchor priority over readable heading with same name
const PRIORITY_DOC = '# intro\n\n## Custom Target {#intro}\n'
const pOutline = eng.extractDocumentOutline(PRIORITY_DOC, 'md', 1)
const rPri = eng.resolveAnchorTargets(pOutline, 'intro')
r.eq(rPri.status, 'unique', 'explicit anchor beats same-text heading')
r.eq(rPri.matchKind, 'explicit', 'explicit anchor priority matchKind=explicit')
r.eq(rPri.target.line, 3, 'explicit anchor priority picks line 3 over line 1')

// CRLF + BOM + CJK + emoji byte & UTF-16 accuracy
const CRLF_DOC = '\uFEFF# 开头 🚀\r\n正文\r\n## 第二节 {#sec-2}\r\n'
const cOutline = eng.extractDocumentOutline(CRLF_DOC, 'ad', 4)
r.eq(cOutline.headings.length, 2, 'CRLF+BOM+emoji extracts 2 headings')
r.eq(
  CRLF_DOC.slice(cOutline.headings[1].unitStart, cOutline.headings[1].unitEnd),
  '## 第二节 {#sec-2}',
  'CRLF+BOM+emoji UTF-16 slice exact',
)

r.finish({ wallMs: Math.round(t0() - body) })
