// tests/default-editor/065/lib/mock-aaid.mjs — deterministic local HTTP mock
// implementing canonical AutoAI `auto-ai-daemon` (`aaid`) wire endpoints:
//   GET /v1/status
//   GET /v1/models
//   POST /v1/chat/completions (ContentBlock::Text tagged {"type":"text","text":"..."})
import http from 'node:http'

export async function startMockAaid({
  port = 0,
  defaultModel = 'auto-local-qwen-7b',
  models = [
    { provider: 'local', model: 'auto-local-qwen-7b' },
    { provider: 'local', model: 'tier:mid' },
  ],
} = {}) {
  const calls = []
  let online = true

  const server = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      if (!online) {
        req.socket.destroy()
        return
      }
      const raw = Buffer.concat(chunks).toString('utf8')
      let body = null
      try { body = raw ? JSON.parse(raw) : null } catch {}

      if (req.url === '/v1/status') {
        calls.push({ endpoint: '/v1/status', method: req.method, at: Date.now() })
        if (req.method !== 'GET') {
          res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({ error: 'method not allowed: /v1/status requires GET' }))
          return
        }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({
          status: 'running',
          current_model: defaultModel,
          pools: [{ provider: 'local', available_permits: 4, max_concurrency: 4, in_use: 0 }],
        }))
        return
      }

      if (req.url === '/v1/models') {
        calls.push({ endpoint: '/v1/models', method: req.method, at: Date.now() })
        if (req.method !== 'GET') {
          res.writeHead(405, { 'content-type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({ error: 'method not allowed: /v1/models requires GET' }))
          return
        }
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({ models }))
        return
      }

      if (req.url === '/v1/chat/completions' && req.method === 'POST') {
        const userText = body?.messages?.[0]?.content?.[0]?.text || ''
        calls.push({
          endpoint: '/v1/chat/completions',
          method: req.method,
          at: Date.now(),
          request: body,
          userText,
        })

        let reply = ''
        if (userText.includes('请润色并规范')) {
          const idx = userText.indexOf('\n\n')
          const src = idx >= 0 ? userText.slice(idx + 2) : userText
          reply = src
            .replace(/\r\n/g, '\n')
            .replace(/^\* /gm, '- ')
            .replace(/^##([^\s#])/gm, '## $1')
            .replace(/待完善草稿。?/g, '已完成本地优先架构润色与条款校验。')
            .replace(/[ \t]+$/gm, '')
        } else if (userText.includes('推荐 3-5 个简洁的标签')) {
          reply = '本地优先, 知识副驾驶, 架构设计'
        } else if (userText.includes('待办行动项')) {
          reply = '- [ ] 完成 aaid 协议联调与回环校验 [1]\n- [ ] 验证单步撤销与 Frontmatter 无损补丁 [2]'
        } else if (userText.includes('摘要')) {
          reply = '核心结论：本地优先 AI 副驾驶通过 [1] 零密钥本地回环与 [2] 邻域知识图谱实现可审查的无损改写。'
        } else {
          reply = '根据 [1] 主文档与 [2] 关联安全基线：全部修改建议须经行级 Diff 确认并通过单步事务应用，绝不直接覆写磁盘。'
        }

        if (userText.includes('__STRING_CONTENT__')) {
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({
            model: body?.model || defaultModel,
            content: 'Real auto-ai-daemon plain string reply [1]',
            tool_calls: [],
            stop_reason: 'end_turn',
            usage: { input_tokens: 42, output_tokens: 18 },
          }))
          return
        }

        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({
          model: body?.model || defaultModel,
          content: [{ type: 'text', text: reply }],
          tool_calls: [],
          stop_reason: 'end_turn',
          usage: { input_tokens: 128, output_tokens: 46 },
        }))
        return
      }

      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'not found' }))
    })
  })

  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve))
  const addr = server.address()
  const actualPort = typeof addr === 'object' && addr ? addr.port : port
  return {
    url: `http://127.0.0.1:${actualPort}`,
    port: actualPort,
    calls,
    setOnline: (v) => { online = Boolean(v) },
    stop: () => new Promise((resolve) => server.close(() => resolve())),
  }
}
