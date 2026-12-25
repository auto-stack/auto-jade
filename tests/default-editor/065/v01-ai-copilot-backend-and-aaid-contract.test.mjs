// tests/default-editor/065/v01-ai-copilot-backend-and-aaid-contract.test.mjs
// V-01/AC-01: Backend contract for PLAN-065 Local-First AI Knowledge Copilot:
//   - GET /api/ai_status (connected mock aaid, disabled none, SSRF non-loopback & credential rejection, unreachable)
//   - POST /api/ai_assist (canonical aaid ContentBlock::Text wire, 1-hop outlink+backlink context_sources,
//     deterministic offline fallback for ask/summarize/polish/outline/suggest_tags)
//   - Strictly ZERO workspace disk writes across all probes and assist calls.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { recorder, snapshotDir, t0 } from './lib/recorder.mjs'
import { startBackendOnly, BACK_PORT } from './lib/session.mjs'
import { startMockAaid } from './lib/mock-aaid.mjs'

const CASE_ID = '065-v01-ai-copilot-backend-and-aaid-contract'
const r = recorder(CASE_ID)

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'jade065-v01-'))
const ws = path.join(tmpRoot, 'ws')
const userDataDir = path.join(tmpRoot, 'userdata')
fs.mkdirSync(ws, { recursive: true })
fs.mkdirSync(userDataDir, { recursive: true })

const mainDocContent = [
  '---',
  'title: 主方案设计',
  'tags:',
  '  - 知识库',
  '---',
  '',
  '# 主方案设计',
  '',
  '本方案通过 [[安全基线]] 实现本地优先的 AI 副驾驶。   ',
  '禁止纳入的异常引用：[[外链秘密]] 与 [[binary-bad]]。',
  '',
  '',
  '',
  '##架构目标',
  '* 待完善草稿。',
  '- [ ] 完成回环 SSRF 校验',
  'TODO: 补充离线摘要测试',
  '',
].join('\n')

const outNeighborContent = [
  '---',
  'title: 安全基线',
  'tags:',
  '  - 安全基线',
  '  - 隐私保护',
  '---',
  '',
  '# 安全基线',
  '',
  '严格禁止向非回环地址发送文档上下文，所有修改必须经过行级 Diff 审查。',
  '',
].join('\n')

const inBacklinkContent = [
  '---',
  'title: 架构评审纪要',
  'tags:',
  '  - 架构设计',
  '---',
  '',
  '# 架构评审纪要',
  '',
  '本次评审确认 [[主方案设计]] 采用 AutoAI aaid 协议并保持零写盘只读快照。',
  '',
].join('\n')

fs.writeFileSync(path.join(ws, '主方案设计.ad'), mainDocContent, 'utf8')
fs.writeFileSync(path.join(ws, '安全基线.ad'), outNeighborContent, 'utf8')
fs.writeFileSync(path.join(ws, '架构评审纪要.ad'), inBacklinkContent, 'utf8')
// F-02 regression fixtures: external symlink escape + invalid non-UTF-8 binary .ad file
const externalSecretPath = path.join(tmpRoot, 'external-secret.ad')
fs.writeFileSync(externalSecretPath, '# 外部秘密\n\nTOP_SECRET_LEAK_TOKEN_9999\n', 'utf8')
fs.symlinkSync(externalSecretPath, path.join(ws, '外链秘密.ad'))
fs.writeFileSync(path.join(ws, 'binary-bad.ad'), Buffer.from([0xff, 0xfe, 0x00, 0x80, 0xc3, 0x28]))

const wsSnapBefore = snapshotDir(ws)

async function apiGet(baseUrl, ep) {
  const res = await fetch(`${baseUrl}${ep}`)
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

async function apiPost(baseUrl, ep, body) {
  const res = await fetch(`${baseUrl}${ep}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const txt = await res.text()
  let parsed = JSON.parse(txt)
  if (typeof parsed === 'string') parsed = JSON.parse(parsed)
  return parsed
}

const mock = await startMockAaid({ defaultModel: 'auto-local-qwen-7b' })
const started = t0()

try {
  // ---- 1. Connected mock `aaid` ----
  const bConn = await startBackendOnly('v01-conn', {
    ws,
    backPort: BACK_PORT,
    backEnv: {
      AUTO_JADE_USER_DATA_DIR: userDataDir,
      AUTO_JADE_LAYOUT_PREFS_PATH: path.join(userDataDir, 'layout-prefs.json'),
      AUTO_JADE_AI_URL: mock.url,
    },
  })
  try {
    const st = await apiGet(bConn.baseUrl, '/api/ai_status')
    r.eq(st.ok, true, 'connected ai_status ok')
    r.eq(st.protocol, 'auto-ai.aaid/1', 'connected ai_status protocol')
    r.eq(st.available, true, 'connected ai_status available=true')
    r.eq(st.disabled, false, 'connected ai_status disabled=false')
    r.eq(st.rejected_url, false, 'connected ai_status rejected_url=false')
    r.eq(st.default_model, 'auto-local-qwen-7b', 'connected default_model matches mock aaid')
    r.check(Array.isArray(st.models) && st.models.includes('auto-local-qwen-7b'), 'connected models includes auto-local-qwen-7b', JSON.stringify(st.models))
    // F-01 regression: strictly GET /v1/status and GET /v1/models (zero POST probes, zero Tokio panics)
    const statusCalls = mock.calls.filter((c) => c.endpoint === '/v1/status')
    const modelsCalls = mock.calls.filter((c) => c.endpoint === '/v1/models')
    r.check(statusCalls.length >= 1 && statusCalls.every((c) => c.method === 'GET'), 'probe uses authentic GET /v1/status', JSON.stringify(statusCalls))
    r.check(modelsCalls.length >= 1 && modelsCalls.every((c) => c.method === 'GET'), 'probe uses authentic GET /v1/models', JSON.stringify(modelsCalls))

    // Test layout_prefs_set accepts right_tab="ai"
    const lp = await apiPost(bConn.baseUrl, '/api/layout_prefs_set', {
      left_open: true,
      left_tab: 'files',
      left_width: 240,
      right_open: true,
      right_tab: 'ai',
      right_width: 300,
      focus_mode: false,
    })
    r.eq(lp.ok, true, 'layout_prefs_set right_tab=ai ok')
    r.eq(lp.right_tab, 'ai', 'layout_prefs_set preserves right_tab=ai')

    // POST /api/ai_assist ask with 1-hop neighbors
    const askRes = await apiPost(bConn.baseUrl, '/api/ai_assist', {
      action: 'ask',
      doc_path: '主方案设计.ad',
      doc_rev: 7,
      source_text: mainDocContent,
      selection_text: '',
      question: '安全基线与评审纪要有什么要求？',
      include_neighbors: true,
      model: '',
      max_context_chars: 6000,
    })
    r.eq(askRes.ok, true, 'aaid ask ok')
    r.eq(askRes.mode, 'aaid', 'aaid ask mode=aaid')
    r.eq(askRes.base_rev, 7, 'aaid ask base_rev=7')
    r.check(askRes.answer.includes('[1]') && askRes.answer.includes('[2]'), 'aaid ask answer carries citations', askRes.answer)
    const ctxPaths = (askRes.context_sources || []).map((s) => s.path)
    r.eq(ctxPaths[0], '主方案设计.ad', 'context_sources[0] is active doc')
    r.check(ctxPaths.includes('安全基线.ad'), '1-hop outgoing neighbor extracted', JSON.stringify(ctxPaths))
    r.check(ctxPaths.includes('架构评审纪要.ad'), '1-hop incoming backlink extracted', JSON.stringify(ctxPaths))
    // F-02 regression: rejected external symlink & non-UTF-8 binary .ad must be completely excluded
    r.check(!ctxPaths.includes('外链秘密.ad'), 'F-02: external symlink excluded from context_sources', JSON.stringify(ctxPaths))
    r.check(!ctxPaths.includes('binary-bad.ad'), 'F-02: non-UTF-8 binary .ad excluded from context_sources', JSON.stringify(ctxPaths))

    // Verify authentic canonical `aaid` CompletionRequest wire body
    const compCalls = mock.calls.filter((c) => c.endpoint === '/v1/chat/completions')
    r.check(compCalls.length >= 1, 'mock aaid received /v1/chat/completions POST')
    const wireReq = compCalls[compCalls.length - 1]?.request
    r.eq(wireReq?.messages?.[0]?.role, 'user', 'canonical wire messages[0].role=user')
    r.eq(wireReq?.messages?.[0]?.content?.[0]?.type, 'text', 'canonical wire ContentBlock::Text tagged type=text')
    r.check(typeof wireReq?.messages?.[0]?.content?.[0]?.text === 'string' && wireReq.messages[0].content[0].text.includes('安全基线'), 'canonical wire text carries 1-hop context')
    r.check(!String(wireReq?.messages?.[0]?.content?.[0]?.text || '').includes('TOP_SECRET_LEAK_TOKEN_9999'), 'F-02: external symlink content never leaked to prompt')
    r.eq(wireReq?.stream, false, 'canonical wire stream=false')
    r.check(Array.isArray(wireReq?.tools) && Array.isArray(wireReq?.model_chain), 'canonical wire tools & model_chain arrays present')

    // F-01 regression: real auto-ai-daemon plain string `CompletionResponse.content` parsing
    const strResp = await apiPost(bConn.baseUrl, '/api/ai_assist', {
      action: 'ask',
      doc_path: '主方案设计.ad',
      doc_rev: 7,
      source_text: mainDocContent,
      selection_text: '',
      question: '__STRING_CONTENT__ 验证纯字符串 content 解析',
      include_neighbors: false,
      model: '',
      max_context_chars: 6000,
    })
    r.eq(strResp.mode, 'aaid', 'plain-string CompletionResponse.content mode=aaid')
    r.eq(strResp.answer, 'Real auto-ai-daemon plain string reply [1]', 'plain-string CompletionResponse.content parsed cleanly')

    // Polish + suggest_tags via aaid
    const polRes = await apiPost(bConn.baseUrl, '/api/ai_assist', {
      action: 'polish',
      doc_path: '主方案设计.ad',
      doc_rev: 7,
      source_text: mainDocContent,
      selection_text: '',
      question: '',
      include_neighbors: false,
      model: '',
      max_context_chars: 6000,
    })
    r.eq(polRes.mode, 'aaid', 'aaid polish mode=aaid')
    r.eq(polRes.target_scope, 'replace_full', 'aaid polish target_scope=replace_full')
    r.check(polRes.proposed_text.includes('已完成本地优先架构润色'), 'aaid polish returns proposed_text')

    const tagRes = await apiPost(bConn.baseUrl, '/api/ai_assist', {
      action: 'suggest_tags',
      doc_path: '主方案设计.ad',
      doc_rev: 7,
      source_text: mainDocContent,
      selection_text: '',
      question: '',
      include_neighbors: false,
      model: '',
      max_context_chars: 6000,
    })
    r.check(
      Array.isArray(tagRes.suggested_tags) && tagRes.suggested_tags.includes('本地优先') && tagRes.suggested_tags.every((t) => !t.startsWith('#')),
      'aaid suggest_tags clean list without #',
      JSON.stringify(tagRes.suggested_tags),
    )
    const backLogPath = path.join(path.dirname(new URL(import.meta.url).pathname), '.runtime', 'back-v01-conn.log')
    const backLogText = fs.existsSync(backLogPath) ? fs.readFileSync(backLogPath, 'utf8') : ''
    r.check(!backLogText.includes('Cannot start a runtime from within a runtime') && !backLogText.includes('panicked at'), 'F-01: zero Tokio panics in backend log', backLogText.slice(-300))
  } finally {
    await bConn.stop()
  }

  const callsBeforeDisabled = mock.calls.length

  // ---- 2. Explicitly disabled (`AUTO_JADE_AI_URL=none`) + all 5 offline actions ----
  const bOff = await startBackendOnly('v01-disabled', {
    ws,
    backPort: BACK_PORT + 1,
    backEnv: {
      AUTO_JADE_USER_DATA_DIR: userDataDir,
      AUTO_JADE_AI_URL: 'none',
    },
  })
  try {
    const st = await apiGet(bOff.baseUrl, '/api/ai_status')
    r.eq(st.available, false, 'disabled ai_status available=false')
    r.eq(st.disabled, true, 'disabled ai_status disabled=true')
    r.eq(st.offline_fallback, true, 'disabled ai_status offline_fallback=true')
    r.eq(mock.calls.length, callsBeforeDisabled, 'disabled mode makes zero outbound calls')

    // Offline ask
    const oAsk = await apiPost(bOff.baseUrl, '/api/ai_assist', {
      action: 'ask',
      doc_path: '主方案设计.ad',
      doc_rev: 3,
      source_text: mainDocContent,
      selection_text: '',
      question: '安全基线 审查',
      include_neighbors: true,
      model: '',
      max_context_chars: 6000,
    })
    r.eq(oAsk.mode, 'offline', 'offline ask mode=offline')
    r.check(oAsk.answer.includes('[1]') || oAsk.answer.includes('[2]'), 'offline ask returns grounded citations', oAsk.answer)

    // Offline summarize
    const oSum = await apiPost(bOff.baseUrl, '/api/ai_assist', {
      action: 'summarize',
      doc_path: '主方案设计.ad',
      doc_rev: 3,
      source_text: mainDocContent,
      selection_text: '',
      question: '',
      include_neighbors: true,
      model: '',
      max_context_chars: 6000,
    })
    r.eq(oSum.mode, 'offline', 'offline summarize mode=offline')
    r.check(oSum.proposed_text.includes('## AI 摘要'), 'offline summarize proposed_text appendable')

    // Offline polish
    const oPol = await apiPost(bOff.baseUrl, '/api/ai_assist', {
      action: 'polish',
      doc_path: '主方案设计.ad',
      doc_rev: 3,
      source_text: mainDocContent,
      selection_text: '',
      question: '',
      include_neighbors: false,
      model: '',
      max_context_chars: 6000,
    })
    r.check(oPol.proposed_text.includes('## 架构目标') && oPol.proposed_text.includes('- 待完善草稿。'), 'offline polish normalizes heading & bullet', oPol.proposed_text)
    r.check(!oPol.proposed_text.includes('\n\n\n'), 'offline polish collapses triple blank lines')

    // Offline outline
    const oOut = await apiPost(bOff.baseUrl, '/api/ai_assist', {
      action: 'outline',
      doc_path: '主方案设计.ad',
      doc_rev: 3,
      source_text: mainDocContent,
      selection_text: '',
      question: '',
      include_neighbors: false,
      model: '',
      max_context_chars: 6000,
    })
    r.check(oOut.proposed_text.includes('- [ ]') && oOut.proposed_text.includes('TODO'), 'offline outline extracts action items', oOut.proposed_text)

    // Offline suggest_tags
    const oTags = await apiPost(bOff.baseUrl, '/api/ai_assist', {
      action: 'suggest_tags',
      doc_path: '主方案设计.ad',
      doc_rev: 3,
      source_text: mainDocContent,
      selection_text: '',
      question: '',
      include_neighbors: false,
      model: '',
      max_context_chars: 6000,
    })
    r.check(Array.isArray(oTags.suggested_tags) && oTags.suggested_tags.length >= 2, 'offline suggest_tags returns >=2 tags', JSON.stringify(oTags.suggested_tags))
  } finally {
    await bOff.stop()
  }

  // ---- 3. SSRF Non-loopback URL Rejection (http://example.com:8080 & http://127.0.0.1@evil.com) ----
  const bSsrf1 = await startBackendOnly('v01-ssrf1', {
    ws,
    backPort: BACK_PORT + 2,
    backEnv: {
      AUTO_JADE_USER_DATA_DIR: userDataDir,
      AUTO_JADE_AI_URL: 'http://example.com:8080',
    },
  })
  try {
    const tSsrf = t0()
    const st = await apiGet(bSsrf1.baseUrl, '/api/ai_status')
    const elapsed = t0() - tSsrf
    r.eq(st.available, false, 'SSRF remote host available=false')
    r.eq(st.rejected_url, true, 'SSRF remote host rejected_url=true')
    r.eq(st.offline_fallback, true, 'SSRF remote host offline_fallback=true')
    r.check(elapsed < 800, 'SSRF rejection fast (zero outbound network)', `${Math.round(elapsed)}ms`)
  } finally {
    await bSsrf1.stop()
  }

  const bSsrf2 = await startBackendOnly('v01-ssrf2', {
    ws,
    backPort: BACK_PORT + 3,
    backEnv: {
      AUTO_JADE_USER_DATA_DIR: userDataDir,
      AUTO_JADE_AI_URL: 'http://127.0.0.1@evil.com:17654',
    },
  })
  try {
    const st = await apiGet(bSsrf2.baseUrl, '/api/ai_status')
    r.eq(st.available, false, 'SSRF credential URL available=false')
    r.eq(st.rejected_url, true, 'SSRF credential URL rejected_url=true')
  } finally {
    await bSsrf2.stop()
  }

  // ---- 4. Unreachable loopback port fallback ----
  const bUnreach = await startBackendOnly('v01-unreach', {
    ws,
    backPort: BACK_PORT + 4,
    backEnv: {
      AUTO_JADE_USER_DATA_DIR: userDataDir,
      AUTO_JADE_AI_URL: 'http://127.0.0.1:1',
    },
  })
  try {
    const st = await apiGet(bUnreach.baseUrl, '/api/ai_status')
    r.eq(st.available, false, 'unreachable loopback available=false')
    r.eq(st.disabled, false, 'unreachable loopback disabled=false')
    r.eq(st.rejected_url, false, 'unreachable loopback rejected_url=false')
    r.eq(st.offline_fallback, true, 'unreachable loopback offline_fallback=true')
  } finally {
    await bUnreach.stop()
  }

  // ---- 5. ZERO DISK WRITES INVARIANT ----
  const wsSnapAfter = snapshotDir(ws)
  r.eq(JSON.stringify(wsSnapAfter), JSON.stringify(wsSnapBefore), 'workspace directory 100% untouched (zero disk writes)')
} finally {
  await mock.stop()
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

r.finish({ wallMs: Math.round(t0() - started) })
