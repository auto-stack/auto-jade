// tests/default-editor/061/lib/mock-pub-provider.mjs — deterministic local HTTP
// `publishing.fpack/1` provider for PLAN-061 headless tests (sub-50ms startup).
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'

export async function startMockPubProvider({ port = 0, providerId = 'auto-pub-mock', providerVersion = '0.1.0' } = {}) {
  const calls = []
  const server = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      let body = {}
      try { body = raw ? JSON.parse(raw) : {} } catch {}

      if (req.url === '/status' || req.url === '/health') {
        calls.push({ endpoint: '/status', at: Date.now() })
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({
          ok: true,
          capability: 'publishing',
          protocol: 'publishing.fpack/1',
          provider_id: providerId,
          provider_version: providerVersion,
        }))
        return
      }

      if (req.url === '/export' && req.method === 'POST') {
        const snapshotExists = Boolean(body.source_file && fs.existsSync(body.source_file))
        const snapshotText = snapshotExists ? fs.readFileSync(body.source_file, 'utf8') : ''
        calls.push({
          endpoint: '/export',
          at: Date.now(),
          request: body,
          snapshotExists,
          snapshotText,
        })

        // Fault injection: simulate provider compile failure (including writing a partial file that backend must clean up).
        if (snapshotText.includes('__INJECT_PUB_FAIL__')) {
          if (body.out_path) {
            fs.mkdirSync(path.dirname(body.out_path), { recursive: true })
            fs.writeFileSync(body.out_path, 'PARTIAL_BROKEN_ARTIFACT', 'utf8')
          }
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
          res.end(JSON.stringify({
            ok: false,
            exit_code: 2,
            reason: 'Typst 排版编译失败（测试注入故障）',
            detail: 'E_TYPST_COMPILE: injected failure',
            diagnostics: [{ code: 'E_TYPST_COMPILE', detail: 'injected failure' }],
          }))
          return
        }

        const outPath = String(body.out_path || '')
        fs.mkdirSync(path.dirname(outPath), { recursive: true })
        const fmt = String(body.format || 'pdf').toLowerCase()
        let content
        if (fmt === 'html') {
          content = `<!doctype html><html><head><meta charset="utf-8"><title>${body.template}</title></head><body data-template="${body.template}" data-paper="${body.paper}" data-cols="${body.columns}" data-base="${body.base_dir}"><pre>${snapshotText}</pre></body></html>\n`
        } else if (fmt === 'svg') {
          content = `<svg xmlns="http://www.w3.org/2000/svg" width="595" height="842"><text x="24" y="42">${body.template}:${body.paper}:${body.columns}</text></svg>\n`
        } else {
          content = `%PDF-1.7\n% AutoPub Mock (${body.template} / ${body.paper} / cols=${body.columns} / ${body.font_size})\n% doc=${body.doc_path} rev=${body.doc_rev} base_dir=${body.base_dir}\n% snapshot_len=${Buffer.byteLength(snapshotText, 'utf8')}\n%%EOF\n`
        }
        fs.writeFileSync(outPath, content, 'utf8')
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify({
          ok: true,
          diagnostics: [{ code: 'I_MOCK_PUB', detail: `rendered ${fmt} with ${body.template}` }],
        }))
        return
      }

      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: false, reason: 'not found' }))
    })
  })

  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve))
  const addr = server.address()
  const actualPort = typeof addr === 'object' && addr ? addr.port : port
  return {
    url: `http://127.0.0.1:${actualPort}`,
    port: actualPort,
    calls,
    stop: () => new Promise((resolve) => server.close(() => resolve())),
  }
}
