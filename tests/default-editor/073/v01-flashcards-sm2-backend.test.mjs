// tests/default-editor/073/v01-flashcards-sm2-backend.test.mjs
// V-01/AC-01: Generated Rust HTTP backend verification for PLAN-073 AutoFlash:
//   1. GET /api/flashcards_query:
//      - Extracts single-line QA (` :: ` with spaces on both sides, optional leading list marker stripped)
//        and Cloze (`==target==` ONLY in docs with `#flashcard` or `#复习` in YAML tags or inline body)
//      - Strictly skips YAML Frontmatter, multi-length fenced code blocks (``` / ~~~~), inline backticks
//        (single & multi-backtick), Rust/C++ `std::fs::read` (no spaces around `::`), non-tagged `==...==`,
//        empty `====` / `===`, hidden dotdirs, symlinks, and invalid UTF-8 files
//      - Missing <user_data_dir>/flashcards-sm2.json -> default empty state (`corrupt: false`) with ZERO disk writes
//   2. POST /api/flashcard_review:
//      - Rejects invalid card_id, out-of-range rating (0/5), invalid calendar date_override (2026-02-30) with ZERO writes
//      - Deterministic fixed-point 4-tier SM-2 math:
//          * rating=3 (Good): 1 -> 6 -> round(6 * 2.50) = 15, EF stays 250
//          * rating=1 (Again): resets reps=0, iv=1, EF drops by 20 flooring strictly at >= 130
//          * rating=4 (Easy): 4 -> 10, EF rises by 15 capping at <= 350
//          * rating=2 (Hard): 1 -> 2, EF drops by 15
//      - Persists strictly into <user_data_dir>/flashcards-sm2.json
//   3. Corrupt JSON fallback (`corrupt: true` + diagnostic, zero crash, zero workspace writes)
//   4. POST /api/flashcard_reset (single card_id & full reset)
//   5. 100% ZERO DISK WRITES inside user workspace across the entire test!
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackendOnly } from './lib/session.mjs'

const CASE_ID = '073-v01-flashcards-sm2-backend'
const r = recorder(CASE_ID)

async function getJson(baseUrl, route) {
  const res = await fetch(`${baseUrl}${route}`, { method: 'GET' })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

async function postJson(baseUrl, route, body) {
  const res = await fetch(`${baseUrl}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade073-v01-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
const outsideDoc = path.join(tmpRoot, 'outside.md')

fs.mkdirSync(path.join(ws, '架构笔记'), { recursive: true })
fs.mkdirSync(path.join(ws, '复习册'), { recursive: true })
fs.mkdirSync(path.join(ws, '.hidden'), { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })

// Outside symlink target (MUST be skipped)
fs.writeFileSync(outsideDoc, 'symlink_q :: symlink_a\n', 'utf8')
fs.symlinkSync(outsideDoc, path.join(ws, 'sym-doc.md'))

// Hidden dotdir doc (MUST be skipped)
fs.writeFileSync(path.join(ws, '.hidden', 'secret.md'), 'hidden_q :: hidden_a\n', 'utf8')

// Invalid UTF-8 file (MUST be skipped without crash)
fs.writeFileSync(path.join(ws, 'bad-utf8.md'), Buffer.from([0xff, 0xfe, 0x61, 0x20, 0x3a, 0x3a, 0x20, 0x62, 0x0a]))

// Doc 1: Root QA doc (NO #flashcard/#复习 tag -> ==...== MUST NOT be extracted!)
// Line numbers carefully verified:
// 1: ---
// 2: title: 核心规范
// 3: note: "fm_q :: fm_a"
// 4: ---
// 5: (blank)
// 6: # 核心规范
// 7: PLAN-044 原子保存的核心校验字段是什么？ :: expected_version
// 8: - 自动保存草稿落盘目录？ :: <user_data_dir>/drafts/
// 9: let data = std::fs::read("a::b");
// 10: 行内反引号 `inline_q :: inline_a` 与 ``multi ` :: ` span`` 不应提取
// 11: 普通文档中的 ==普通高亮== 不是挖空闪卡
// 12..15: ```rust ... ```
// 16..19: ~~~~markdown ... ~~~~
fs.writeFileSync(
  path.join(ws, '核心规范.ad'),
  [
    '---',
    'title: 核心规范',
    'note: "fm_q :: fm_a"',
    '---',
    '',
    '# 核心规范',
    'PLAN-044 原子保存的核心校验字段是什么？ :: expected_version',
    '- 自动保存草稿落盘目录？ :: <user_data_dir>/drafts/',
    'let data = std::fs::read("a::b");',
    '行内反引号 `inline_q :: inline_a` 与 ``multi ` :: ` span`` 不应提取',
    '普通文档中的 ==普通高亮== 不是挖空闪卡',
    '```rust',
    'fence_q :: fence_a',
    '==fence_cloze==',
    '```',
    '~~~~markdown',
    'tilde_q :: tilde_a',
    '~~~~',
  ].join('\n') + '\n',
  'utf8',
)

// Doc 2: YAML frontmatter tags: [flashcard] -> extracts ==cloze== cards
// 1: ---
// 2: title: SM-2 调度原理
// 3: tags: [flashcard, pkm]
// 4: ---
// 5: ==间隔重复== 可以利用遗忘曲线将知识固化至 ==长期记忆==。
// 6: 空挖空 ==== 与等号 === 以及行内 `==代码高亮==` 必须跳过。
fs.writeFileSync(
  path.join(ws, '架构笔记', 'SM2原理.md'),
  [
    '---',
    'title: SM-2 调度原理',
    'tags: [flashcard, pkm]',
    '---',
    '==间隔重复== 可以利用遗忘曲线将知识固化至 ==长期记忆==。',
    '空挖空 ==== 与等号 === 以及行内 `==代码高亮==` 必须跳过。',
  ].join('\n') + '\n',
  'utf8',
)

// Doc 3: Inline #复习 tag at the bottom of the file -> still activates cloze extraction on earlier lines!
// 1: # 记忆法笔记
// 2: 1. 主动回忆的核心在于 ==检索练习==
// 3: #复习
fs.writeFileSync(
  path.join(ws, '复习册', '记忆法.ad'),
  [
    '# 记忆法笔记',
    '1. 主动回忆的核心在于 ==检索练习==',
    '#复习',
  ].join('\n') + '\n',
  'utf8',
)

const wsSnapInitial = snapshotDir(ws)
const stateFile = path.join(userDataDir, 'flashcards-sm2.json')

let sess = null
const startMs = t0()

try {
  sess = await startBackendOnly('v01', { ws, backEnv: { AUTO_JADE_DATA_DIR: userDataDir } })
  const base = sess.baseUrl

  // === 1. Pure read-only query with missing SM-2 state file ===
  const q0 = await getJson(base, '/api/flashcards_query')
  r.eq(q0.ok, true, 'flashcards_query returns ok=true')
  r.eq(q0.corrupt, false, 'missing SM-2 state file reports corrupt=false')
  r.eq(q0.source, 'default', 'missing SM-2 state file reports source=default')
  r.check(!fs.existsSync(stateFile), 'missing SM-2 state file triggers ZERO disk writes in user_data_dir')
  r.eq(snapshotDir(ws), wsSnapInitial, 'flashcards_query performs STRICT ZERO disk writes in workspace')

  r.eq(q0.total_cards, 5, 'extracts exactly 5 valid cards (2 QA + 3 Cloze) skipping all traps')
  r.eq(q0.new_count, 5, 'all 5 cards start in state=new')
  r.eq(q0.due_count, 0, 'fresh vault due_count=0')
  r.eq(q0.mastered_count, 0, 'fresh vault mastered_count=0')
  r.eq((q0.decks || []).length, 3, 'aggregates 3 decks: (根目录), 架构笔记, 复习册')

  const qa1 = (q0.cards || []).find((c) => c.front.includes('PLAN-044'))
  const qa2 = (q0.cards || []).find((c) => c.front.includes('自动保存草稿落盘目录'))
  const cl1 = (q0.cards || []).find((c) => c.cloze_answer === '间隔重复')
  const cl2 = (q0.cards || []).find((c) => c.cloze_answer === '长期记忆')
  const cl3 = (q0.cards || []).find((c) => c.cloze_answer === '检索练习')

  r.check(Boolean(qa1) && qa1.kind === 'qa' && qa1.back === 'expected_version', 'Rule A extracts single-line QA card cleanly')
  r.eq(qa1?.line, 7, 'QA card 1 carries exact 1-based line number 7 (accounting for YAML Frontmatter)')
  r.eq(qa1?.deck, '(根目录)', 'root-level card assigned to (根目录) deck')
  r.check(Boolean(qa2) && !qa2.front.startsWith('- '), 'Rule A strips leading list marker `- ` from front')
  r.eq(qa2?.line, 8, 'QA card 2 carries exact line number 8')

  r.check(Boolean(cl1) && cl1.kind === 'cloze' && cl1.front.includes('[...]') && cl1.full_text.includes('间隔重复'), 'Rule B extracts YAML #flashcard cloze 1 with [...] mask & full_text')
  r.eq(cl1?.line, 5, 'Cloze card 1 carries exact line number 5')
  r.eq(cl1?.deck, '架构笔记', 'subfolder card assigned to top-level folder deck')
  r.check(Boolean(cl2) && cl2.front.includes('间隔重复') && cl2.front.includes('[...]'), 'Rule B extracts second cloze on same line cleanly stripping peer == delimiters')
  r.check(Boolean(cl3) && cl3.kind === 'cloze' && cl3.line === 2 && !cl3.front.startsWith('1. '), 'Rule B activates from bottom inline #复习 tag and strips ordered list prefix')

  // Ensure ZERO trap extractions
  const allJson = JSON.stringify(q0.cards || [])
  r.check(!allJson.includes('fm_q') && !allJson.includes('fence_q') && !allJson.includes('tilde_q'), 'strictly skips Frontmatter & multi-length fenced code blocks')
  r.check(!allJson.includes('inline_q') && !allJson.includes('std::fs::read'), 'strictly skips inline backticks and Rust std::fs::read without spaces')
  r.check(!allJson.includes('普通高亮') && !allJson.includes('代码高亮') && !allJson.includes('hidden_q') && !allJson.includes('symlink_q'), 'strictly skips non-tagged ==, inline code ==, dotdirs, and symlinks')
  r.eq(JSON.stringify(qa1?.preview_intervals), JSON.stringify([1, 1, 1, 4]), 'new card preview_intervals are [1, 1, 1, 4]')

  // === 2. Input validation rejections (ZERO disk writes) ===
  const badId = await postJson(base, '/api/flashcard_review', { card_id: '../escape', rating: 3, date_override: '' })
  const badR0 = await postJson(base, '/api/flashcard_review', { card_id: qa1.card_id, rating: 0, date_override: '' })
  const badR5 = await postJson(base, '/api/flashcard_review', { card_id: qa1.card_id, rating: 5, date_override: '' })
  const badDate = await postJson(base, '/api/flashcard_review', { card_id: qa1.card_id, rating: 3, date_override: '2026-02-30' })
  r.eq(badId.ok, false, 'rejects traversal card_id')
  r.eq(badR0.ok, false, 'rejects rating=0')
  r.eq(badR5.ok, false, 'rejects rating=5')
  r.eq(badDate.ok, false, 'rejects invalid calendar date_override 2026-02-30')
  r.check(!fs.existsSync(stateFile), 'rejected review requests perform ZERO disk writes')

  // === 3. Deterministic Fixed-Point SM-2 Math & Isolated Persistence ===
  // Good progression: 1 -> 6 -> round(6 * 2.50) = 15
  const rev1 = await postJson(base, '/api/flashcard_review', { card_id: qa1.card_id, rating: 3, date_override: '2026-12-26' })
  r.check(rev1.ok && rev1.repetitions === 1 && rev1.interval_days === 1 && rev1.ease_x100 === 250 && rev1.due_date === '2026-12-27', 'SM-2 Good #1: reps=1, iv=1, ef=250, due=2026-12-27')

  const rev2 = await postJson(base, '/api/flashcard_review', { card_id: qa1.card_id, rating: 3, date_override: '2026-12-27' })
  r.check(rev2.ok && rev2.repetitions === 2 && rev2.interval_days === 6 && rev2.ease_x100 === 250 && rev2.due_date === '2027-01-02', 'SM-2 Good #2: reps=2, iv=6, ef=250, due=2027-01-02 (cross-year exact)')

  const rev3 = await postJson(base, '/api/flashcard_review', { card_id: qa1.card_id, rating: 3, date_override: '2027-01-02' })
  r.check(rev3.ok && rev3.repetitions === 3 && rev3.interval_days === 15 && rev3.ease_x100 === 250 && rev3.due_date === '2027-01-17', 'SM-2 Good #3: reps=3, iv=15, ef=250, due=2027-01-17')

  // Easy progression on qa2: 4 -> 10, EF 250 -> 265 -> 280
  const easy1 = await postJson(base, '/api/flashcard_review', { card_id: qa2.card_id, rating: 4, date_override: '2026-12-26' })
  const easy2 = await postJson(base, '/api/flashcard_review', { card_id: qa2.card_id, rating: 4, date_override: '2026-12-30' })
  r.check(easy1.ok && easy1.interval_days === 4 && easy1.ease_x100 === 265 && easy2.interval_days === 10 && easy2.ease_x100 === 280, 'SM-2 Easy boost: iv 4->10, ef 265->280')

  // Hard progression on cl1: 1 -> 2, EF 250 -> 235 -> 220
  const hard1 = await postJson(base, '/api/flashcard_review', { card_id: cl1.card_id, rating: 2, date_override: '2026-12-26' })
  const hard2 = await postJson(base, '/api/flashcard_review', { card_id: cl1.card_id, rating: 2, date_override: '2026-12-27' })
  r.check(hard1.ok && hard1.interval_days === 1 && hard1.ease_x100 === 235 && hard2.interval_days === 2 && hard2.ease_x100 === 220, 'SM-2 Hard: iv 1->2, ef 235->220')

  // Again reset + EF floor >= 130 on cl2 (reviewed in past so due_date <= today!)
  const again1 = await postJson(base, '/api/flashcard_review', { card_id: cl2.card_id, rating: 1, date_override: '2025-01-01' })
  r.check(again1.ok && again1.repetitions === 0 && again1.interval_days === 1 && again1.ease_x100 === 230, 'SM-2 Again resets reps=0, iv=1, ef=230')
  let floorRes = again1
  for (let i = 0; i < 6; i++) {
    floorRes = await postJson(base, '/api/flashcard_review', { card_id: cl2.card_id, rating: 1, date_override: '2025-01-02' })
  }
  r.eq(floorRes.ease_x100, 130, 'SM-2 EF floors strictly at 130 (>= 130)')

  // Verify isolated state file persisted in <user_data_dir>/flashcards-sm2.json
  r.check(fs.existsSync(stateFile), 'SM-2 state persisted strictly to <user_data_dir>/flashcards-sm2.json')
  const q1 = await getJson(base, '/api/flashcards_query')
  r.eq(q1.corrupt, false, 'persisted SM-2 state loads cleanly with corrupt=false')
  r.check(q1.mastered_count >= 2 && q1.due_count >= 1 && q1.new_count === 1, 'flashcards_query accurately reflects mastered, due, and remaining new cards')

  // === 4. Corrupt JSON safe fallback (ZERO crash, ZERO workspace writes) ===
  fs.writeFileSync(stateFile, '{"version": 1, "records": [{"card_id": "broken', 'utf8')
  const qCorrupt = await getJson(base, '/api/flashcards_query')
  r.eq(qCorrupt.ok, true, 'corrupt flashcards-sm2.json returns ok=true safely')
  r.eq(qCorrupt.corrupt, true, 'corrupt flashcards-sm2.json sets corrupt=true')
  r.check(Boolean(qCorrupt.diagnostic && qCorrupt.diagnostic.length > 0), 'corrupt flashcards-sm2.json includes readable diagnostic')
  r.eq(qCorrupt.new_count, 5, 'corrupt flashcards-sm2.json falls back cleanly to default empty state')

  // === 5. Reset single & all ===
  await postJson(base, '/api/flashcard_review', { card_id: qa1.card_id, rating: 3, date_override: '2026-12-26' })
  await postJson(base, '/api/flashcard_review', { card_id: qa2.card_id, rating: 3, date_override: '2026-12-26' })
  const rst1 = await postJson(base, '/api/flashcard_reset', { card_id: qa1.card_id })
  r.check(rst1.ok && rst1.cleared === 1 && rst1.remaining === 1, 'flashcard_reset removes single card_id cleanly')
  const rstAll = await postJson(base, '/api/flashcard_reset', { card_id: '' })
  r.check(rstAll.ok && rstAll.cleared === 1 && rstAll.remaining === 0, 'flashcard_reset(empty) clears all remaining records')

  // === 6. ABSOLUTE RED LINE: 100% ZERO DISK WRITES INSIDE WORKSPACE ===
  r.eq(snapshotDir(ws), wsSnapInitial, '100% ZERO DISK WRITES inside workspace across entire AutoFlash lifecycle')
} finally {
  if (sess) await sess.stop()
  try { fs.rmSync(tmpRoot, { recursive: true, force: true }) } catch {}
}

const wallMs = Math.round(t0() - startMs)
r.check(wallMs <= 10000, `case wall time ${wallMs} ms <= 10000 ms`)
const res = r.done(wallMs)
if (!res.ok) process.exit(1)
