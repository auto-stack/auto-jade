// tests/default-editor/051/lib/corpus.mjs — deterministic 200-page depth-8
// benchmark corpus generator (PLAN-051 T-01).
//
// Produces:
// - 200 workspace documents (120 .ad + 80 .md, CJK + English, nested to depth 8)
//   with realistic frontmatter (title/tags/aliases), inline #tags, and [[wikilinks]];
// - 100 KiB daily-upper-bound document inside the 200-page depth-8 workspace;
// - Separate 1 MiB stress document (CJK + English + code + links + emoji);
// - Separate standalone single-file fixtures (outside workspace, zero .auto-jade);
// - Exact reproducible SHA-256 hashes & machine/environment metadata.

import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

function sha256(bufOrStr) {
  return crypto.createHash('sha256').update(bufOrStr).digest('hex')
}

function buildSizedDoc({ title, stem, targetBytes, format, tagBase, links }) {
  const lines = [
    '---',
    `title: ${title}`,
    'tags:',
    `- ${tagBase}`,
    '- perf-corpus',
    '- 性能基准',
    'aliases:',
    `- ${stem}-别名`,
    `- alias-${stem}`,
    '---',
    '',
    `# ${title}`,
    '',
    `本文档用于 PLAN-051 固定语料基准测试（格式: .${format}），包含中英文混合文本、行内标签 #bench_${tagBase} 与双链 ${links.map((l) => `[[${l}]]`).join('、')}。`,
    '',
  ]
  let text = lines.join('\n')
  let sec = 1
  while (Buffer.byteLength(text, 'utf8') < targetBytes) {
    const block =
      `## 第 ${sec} 节 Section ${sec}\n\n` +
      `这是第 ${sec} 节的确定性基准正文内容，用于测量打开、增量解析与输入延迟。` +
      `Mixed English and 中文 content referencing [[${links[sec % links.length]}]] and \`inline_code_${sec}\` with [doc link](https://example.com/p/${sec}) plus tag #topic_${sec % 12} and emoji 📝.\n\n` +
      (sec % 7 === 0
        ? `\`\`\`ts\n// fenced block ${sec}\nexport const sample_${sec} = "[[not_a_link]] #not_a_tag"\n\`\`\`\n\n`
        : '')
    text += block
    sec += 1
  }
  return text
}

/**
 * Deterministically materializes the fixed 200-page depth-8 workspace corpus,
 * 100 KiB daily-upper-bound document, 1 MiB stress document, and standalone
 * single-file fixtures under `rootDir`.
 */
export function generateCorpus(rootDir) {
  fs.rmSync(rootDir, { recursive: true, force: true })
  const wsDir = path.join(rootDir, 'workspace-200')
  const stressDir = path.join(rootDir, 'stress')
  const standaloneDir = path.join(rootDir, 'standalone')
  fs.mkdirSync(wsDir, { recursive: true })
  fs.mkdirSync(stressDir, { recursive: true })
  fs.mkdirSync(standaloneDir, { recursive: true })

  // Directory templates from depth 1 (root) up to depth 8 (7 subdirs + filename).
  const dirLevels = [
    '', // depth 1
    'guide', // depth 2
    'guide/中文模块', // depth 3
    'guide/中文模块/notes', // depth 4
    'guide/中文模块/notes/specs', // depth 5
    'guide/中文模块/notes/specs/drafts', // depth 6
    'guide/中文模块/notes/specs/drafts/layer7', // depth 7
    'd1/d2/d3/d4/d5/d6/d7', // depth 8 (file sits at depth 8!)
    '知识库/二级/三级/四级/五级/六级/七级', // depth 8 CJK!
  ]

  const pages = []

  // Page 0: root index.ad
  const indexRel = 'index.ad'
  pages.push({ rel: indexRel, format: 'ad', special: 'index' })

  // Page 1: depth-8 100 KiB daily-upper-bound document (.ad)
  const daily100kRel = 'd1/d2/d3/d4/d5/d6/d7/日常上界-100k.ad'
  pages.push({ rel: daily100kRel, format: 'ad', special: '100k' })

  // Page 2: depth-8 CJK Markdown document (.md)
  const deepCjkMdRel = '知识库/二级/三级/四级/五级/六级/七级/深层中文指南.md'
  pages.push({ rel: deepCjkMdRel, format: 'md', special: 'deep-md' })

  // Remaining 197 pages -> total exactly 200 pages (120 .ad + 80 .md).
  for (let i = 3; i < 200; i++) {
    const isAd = i < 121 // indices 0, 1, 3..120 => 120 .ad; indices 2, 121..199 => 80 .md
    const ext = isAd ? 'ad' : 'md'
    const lvl = dirLevels[i % dirLevels.length]
    const num = String(i).padStart(3, '0')
    const stem = i % 2 === 0 ? `笔记-${num}` : `page-${num}`
    const rel = lvl ? `${lvl}/${stem}.${ext}` : `${stem}.${ext}`
    pages.push({ rel, format: ext, special: '' })
  }

  const allStems = pages.map((p) => path.basename(p.rel, `.${p.format}`))
  const fileManifest = []
  let maxDepth = 0
  let adCount = 0
  let mdCount = 0
  let totalWorkspaceBytes = 0

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]
    const depth = p.rel.split('/').length
    if (depth > maxDepth) maxDepth = depth
    if (p.format === 'ad') adCount += 1
    else mdCount += 1

    const stem = allStems[i]
    const nextStem1 = allStems[(i + 1) % pages.length]
    const nextStem2 = allStems[(i + 7) % pages.length]
    const nextStem3 = allStems[(i + 19) % pages.length]
    let content
    if (p.special === '100k') {
      content = buildSizedDoc({
        title: '日常上界百千字节文档 100KiB',
        stem,
        targetBytes: 102 * 1024,
        format: 'ad',
        tagBase: 'daily100k',
        links: [allStems[0], nextStem1, nextStem2, nextStem3],
      })
    } else if (p.special === 'index') {
      content =
        `---\ntitle: 性能基准总览\ntags:\n- overview\n- 性能基准\naliases:\n- 首页\n- Home\n---\n\n` +
        `# 性能基准总览\n\n` +
        `欢迎进入 PLAN-051 固定 200 页深度 8 语料库。\n\n` +
        `- 日常 100 KiB 上界：[[${allStems[1]}]]\n` +
        `- 深层中文文档：[[${allStems[2]}]]\n` +
        `- 示例关联：[[${allStems[3]}]]、[[${allStems[4]}]]、[[悬空目标-051]]\n` +
        `- 行内标签：#index_anchor #perf_root\n`
    } else {
      const targetBytes = i % 10 === 0 ? 4096 : 1200
      content = buildSizedDoc({
        title: i % 2 === 0 ? `中文文档 ${i}` : `English Note ${i}`,
        stem,
        targetBytes,
        format: p.format,
        tagBase: `group${i % 15}`,
        links: [nextStem1, nextStem2, i % 11 === 0 ? `悬空链接-${i % 5}` : nextStem3],
      })
    }

    const fullPath = path.join(wsDir, p.rel)
    fs.mkdirSync(path.dirname(fullPath), { recursive: true })
    fs.writeFileSync(fullPath, content, 'utf8')
    const bytes = Buffer.byteLength(content, 'utf8')
    totalWorkspaceBytes += bytes
    fileManifest.push({ rel: p.rel, bytes, depth, sha256: sha256(content) })
  }

  fileManifest.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0))
  const corpusHash = sha256(fileManifest.map((f) => `${f.rel}\0${f.bytes}\0${f.sha256}`).join('\n'))

  // Separate 1 MiB stress document (not mixed into small-file budgets).
  const stress1MiBPath = path.join(stressDir, '压力测试-1MiB.md')
  const stress1MiBContent = buildSizedDoc({
    title: '压力测试大文档 1MiB',
    stem: '压力测试-1MiB',
    targetBytes: 1024 * 1024 + 4096,
    format: 'md',
    tagBase: 'stress1m',
    links: [allStems[0], allStems[1], allStems[2]],
  })
  fs.writeFileSync(stress1MiBPath, stress1MiBContent, 'utf8')
  const stress1MiBBytes = Buffer.byteLength(stress1MiBContent, 'utf8')
  const stress1MiBHash = sha256(stress1MiBContent)

  // Standalone single-file fixtures (outside workspace).
  const standaloneDailyPath = path.join(standaloneDir, '独立冷开样本.md')
  const standaloneDailyContent = buildSizedDoc({
    title: '独立单文件冷开样本',
    stem: '独立冷开样本',
    targetBytes: 12 * 1024,
    format: 'md',
    tagBase: 'standalone',
    links: ['字面双链甲', '字面双链乙'],
  })
  fs.writeFileSync(standaloneDailyPath, standaloneDailyContent, 'utf8')

  const standaloneWarmPath = path.join(standaloneDir, '独立热开样本.ad')
  const standaloneWarmContent = buildSizedDoc({
    title: '独立单文件热开样本',
    stem: '独立热开样本',
    targetBytes: 16 * 1024,
    format: 'ad',
    tagBase: 'standalone_warm',
    links: ['目标一', '目标二'],
  })
  fs.writeFileSync(standaloneWarmPath, standaloneWarmContent, 'utf8')

  const daily100kEntry = fileManifest.find((f) => f.rel === daily100kRel)

  return {
    rootDir,
    wsDir,
    stressDir,
    standaloneDir,
    pageCount: pages.length,
    adCount,
    mdCount,
    maxDepth,
    totalWorkspaceBytes,
    corpusHash,
    daily100kRel,
    daily100kPath: path.join(wsDir, daily100kRel),
    daily100kBytes: daily100kEntry.bytes,
    daily100kHash: daily100kEntry.sha256,
    deepCjkMdRel,
    deepCjkMdPath: path.join(wsDir, deepCjkMdRel),
    indexRel,
    indexPath: path.join(wsDir, indexRel),
    stress1MiBPath,
    stress1MiBBytes,
    stress1MiBHash,
    standaloneDailyPath,
    standaloneWarmPath,
  }
}

export function collectMachineMetadata() {
  const cpus = os.cpus() || []
  let power = 'unknown'
  try {
    const psDir = '/sys/class/power_supply'
    if (fs.existsSync(psDir)) {
      const entries = fs.readdirSync(psDir)
      const ac = entries.find((e) => /^AC|ADP|ACAD|mains/i.test(e))
      if (ac && fs.existsSync(path.join(psDir, ac, 'online'))) {
        power = fs.readFileSync(path.join(psDir, ac, 'online'), 'utf8').trim() === '1' ? 'AC-online' : 'battery'
      } else {
        power = entries.length === 0 ? 'AC/desktop(no-battery-sysfs)' : entries.join(',')
      }
    }
  } catch {}
  return {
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.release()}`,
    arch: os.arch(),
    cpuModel: cpus[0]?.model ?? 'unknown',
    cpuCores: cpus.length,
    totalMemGiB: Number((os.totalmem() / (1024 ** 3)).toFixed(2)),
    power,
    displayProtocol: process.env.WAYLAND_DISPLAY
      ? `wayland(${process.env.WAYLAND_DISPLAY})`
      : process.env.DISPLAY
        ? `x11(${process.env.DISPLAY})`
        : 'headless(no-display)',
    nodeVersion: process.version,
    recordedAt: new Date().toISOString(),
  }
}
