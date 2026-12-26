// tests/default-editor/070/v01-slides-mindmap-parser-unit.test.mjs
// V-01/AC-01: Pure Node unit test directly importing scripts/slides-mindmap-core.ts.
// Verifies:
//   - BOM (\uFEFF) + CRLF YAML Frontmatter stripping with exact 1-based original line numbers
//   - AutoSlides `---` divider splitting & `## ` auto-splitting (preserving intro as Slide 1)
//   - Fence protection (``` and ~~~) for `---`, `## `, `# `, and `<!-- note: ... -->`
//   - Single-line & multi-line speaker notes extraction + body stripping
//   - Empty/whitespace-only document clean single-slide fallback
//   - XSS-safe renderSlideHtml (<script>, <img onerror>, javascript: links) + rich Markdown formatting
//   - Mindmap tree parsing with skipped heading levels, top-level list leaf items, exact 1-based line numbers
//   - Deterministic horizontal layout with finite coordinates, branch colors, and collapse/expand hidden counts
import {
  layoutMindmapTree,
  parseMindmapTree,
  parseSlidesDocument,
  renderSlideHtml,
  stripBomAndFrontmatter,
} from '../../../scripts/slides-mindmap-core.ts'
import { recorder, t0 } from './lib/recorder.mjs'

const CASE_ID = '070-v01-slides-mindmap-parser-unit'
const r = recorder(CASE_ID)
const start = t0()

// 1. BOM + CRLF Frontmatter stripping & exact 1-based original line numbers
{
  const doc = [
    '\uFEFF---', // line 1
    'title: "BOM 演示测试"', // line 2
    'tags: [slides, mindmap]', // line 3
    '---', // line 4
    '', // line 5
    '# 第一页标题', // line 6
    '正文段落', // line 7
  ].join('\r\n')

  const stripped = stripBomAndFrontmatter(doc)
  r.eq(stripped.frontmatterEndLine, 4, 'stripBomAndFrontmatter detects closing delimiter at line 4')
  r.eq(stripped.titleFromFrontmatter, 'BOM 演示测试', 'stripBomAndFrontmatter extracts quoted frontmatter title')
  r.eq(stripped.bodyLines[0].lineNo, 5, 'first body line retains exact 1-based lineNo 5')
  r.eq(stripped.bodyLines[1].lineNo, 6, 'H1 heading retains exact 1-based lineNo 6 after BOM+CRLF frontmatter')
  r.eq(stripped.bodyLines[1].text, '# 第一页标题', 'H1 text intact with CRLF stripped')
}

// 2. Explicit `---` splitting + ``` and ~~~ fence protection + single & multi-line speaker notes
{
  const doc = [
    '\uFEFF---', // 1
    'title: 架构演讲', // 2
    '---', // 3
    '# 本地优先知识引擎架构', // 4
    '- 毫秒级增量解析与零写盘预览', // 5
    '```markdown', // 6
    '---', // 7 (inside backtick fence - MUST NOT split!)
    '## 伪二级标题', // 8 (inside backtick fence - MUST NOT split!)
    '<!-- note: 围栏内的假备注 -->', // 9 (inside backtick fence - MUST NOT be extracted!)
    '```', // 10
    '<!-- note: 强调零写盘与毫秒级切换 -->', // 11
    '---', // 12 (real divider)
    '## 第二页：波浪线围栏保护', // 13
    '~~~~yaml', // 14
    '---', // 15 (inside tilde fence - MUST NOT split!)
    '<!-- note: 波浪线围栏内假备注 -->', // 16
    '~~~~', // 17
    '<!-- note:', // 18
    '多行备注第一行', // 19
    '多行备注第二行', // 20
    '-->', // 21
    '---', // 22 (real divider)
    '## 第三页：收尾总结', // 23
    '参考 [[核心规范|规范总纲]] 与 **无损存储**', // 24
  ].join('\r\n')

  const parsed = parseSlidesDocument(doc, '')
  r.eq(parsed.splitMode, 'hr', 'explicit --- dividers select hr splitMode')
  r.eq(parsed.slides.length, 3, 'produces exactly 3 slides (fenced --- ignored)')
  r.eq(parsed.slides[0].title, '本地优先知识引擎架构', 'slide 1 title extracted from H1')
  r.eq(parsed.slides[0].startLine, 4, 'slide 1 startLine preserves exact line 4 after BOM+FM')
  r.eq(parsed.slides[0].notes, '强调零写盘与毫秒级切换', 'slide 1 extracts single-line speaker note')
  r.check(!parsed.slides[0].rawMarkdown.includes('强调零写盘与毫秒级切换'), 'real speaker note stripped from slide 1 body')
  r.check(parsed.slides[0].rawMarkdown.includes('围栏内的假备注'), 'fenced <!-- note: --> preserved inside code block')
  r.eq(parsed.slides[1].title, '第二页：波浪线围栏保护', 'slide 2 title extracted cleanly')
  r.eq(parsed.slides[1].notes, '多行备注第一行\n多行备注第二行', 'slide 2 extracts multi-line speaker note')
  r.check(!parsed.slides[1].rawMarkdown.includes('多行备注第一行'), 'multi-line note stripped from slide 2 body')
  r.check(parsed.slides[1].rawMarkdown.includes('波浪线围栏内假备注'), 'tilde-fenced note preserved in code block')
  r.check(parsed.slides[2].html.includes('jade-slide-wikilink') && parsed.slides[2].html.includes('规范总纲'), 'slide 3 renders [[wikilink|alias]] capsule')
}

// 3. Auto `## ` splitting when no `---` dividers exist (intro above first `## ` kept as Slide 1)
{
  const doc = [
    '# 文档封面',
    '这是封面导语。',
    '',
    '## 第一章 概览',
    '- 要点 A',
    '```md',
    '## 代码块内伪章节',
    '```',
    '',
    '## 第二章 落地',
    '1. 步骤一',
    '2. 步骤二',
  ].join('\n')

  const parsed = parseSlidesDocument(doc, '自动分页测试')
  r.eq(parsed.splitMode, 'h2', 'no --- dividers falls back to h2 auto-split')
  r.eq(parsed.slides.length, 3, 'keeps intro above first ## as Slide 1 + 2 real H2 slides (ignores fenced ##)')
  r.eq(parsed.slides[0].title, '文档封面', 'Slide 1 is intro section')
  r.eq(parsed.slides[1].title, '第一章 概览', 'Slide 2 starts at first real H2')
  r.eq(parsed.slides[2].title, '第二章 落地', 'Slide 3 starts at second real H2')
}

// 4. Empty / whitespace-only document produces clean single empty-state slide
{
  const emptyParsed = parseSlidesDocument('   \n\r\n  ', '空白文档')
  r.eq(emptyParsed.slides.length, 1, 'empty document produces 1 clean fallback slide')
  r.check(emptyParsed.slides[0].html.includes('jade-slide-empty'), 'empty fallback slide renders empty-state UI')
}

// 5. XSS escaping & rich Markdown formatting in renderSlideHtml
{
  const md = [
    '# 标题 <script>window.__xss=1</script>',
    '- [x] 已完成任务 <img src=x onerror="window.__xss=2">',
    '- 普通条目 [恶意链接](javascript:alert(1)) 与 [安全链接](https://example.com)',
    '> 引用段落 **加粗** *斜体* ~~删除~~ `inline <b>code</b>`',
    '| 列A | 列B |',
    '| --- | --- |',
    '| 值1 | 值2 |',
    '```ts',
    'const html = "<img onerror=alert(1)>";',
    '```',
  ].join('\n')

  const html = renderSlideHtml(md)
  r.check(!html.includes('<script>'), 'raw <script> tag escaped in renderSlideHtml')
  r.check(!html.includes('<img '), 'raw <img onerror> tag escaped in renderSlideHtml')
  r.check(!html.includes('javascript:alert'), 'javascript: href neutralized in renderSlideHtml')
  r.check(html.includes('&lt;script&gt;'), 'escaped script text preserved visibly')
  r.check(html.includes('https://example.com'), 'safe https link rendered')
  r.check(html.includes('jade-slide-task is-done'), 'completed task checklist styled')
  r.check(html.includes('<table class="jade-slide-table">'), 'GFM table rendered')
  r.check(html.includes('<div class="jade-slide-code-lang">ts</div>'), 'code block language pill rendered')
}

// 6. Mindmap Tree Parser: BOM+CRLF FM, fence protection, skipped levels (H1 -> H4 -> H2 -> H5), list leaves & exact line numbers
{
  const doc = [
    '\uFEFF---', // 1
    'title: 导图测试', // 2
    '---', // 3
    '# AutoJade 架构总览', // 4 (root)
    '## 无损存储层', // 5 (branch 0)
    '- UTF-8 字节区间', // 6 (item)
    '* PLAN-044 原子保存', // 7 (item)
    '```python', // 8
    '# 围栏内伪一级标题', // 9 (MUST ignore!)
    '## 围栏内伪二级标题', // 10 (MUST ignore!)
    '- 围栏内伪列表项', // 11 (MUST ignore!)
    '```', // 12
    '#### 跳级四级标题', // 13 (child of 无损存储层)
    '## 多维视图', // 14 (branch 1)
    '1. 知识图谱', // 15 (item)
    '+ AutoBase', // 16 (item)
    '##### 跳级五级标题', // 17 (child of 多维视图)
    '~~~md', // 18
    '## 波浪线围栏伪标题', // 19 (MUST ignore!)
    '~~~', // 20
    '## 智能与自愈', // 21 (branch 2)
    '- 健康巡检', // 22 (item)
    '- 周期日历', // 23 (item)
    '- AI 副驾驶', // 24 (item)
  ].join('\r\n')

  const root = parseMindmapTree(doc, 'fallback')
  r.eq(root.kind, 'root', 'single leading H1 becomes root node')
  r.eq(root.label, 'AutoJade 架构总览', 'root label matches H1')
  r.eq(root.line, 4, 'root line is exact 1-based line 4 after BOM+CRLF FM')
  r.eq(root.children.length, 3, 'root has 3 top-level H2 branches (fenced headings ignored)')

  const b0 = root.children[0]
  const b1 = root.children[1]
  const b2 = root.children[2]
  r.eq(b0.line, 5, 'branch 0 line === 5')
  r.eq(b1.line, 14, 'branch 1 line === 14')
  r.eq(b2.line, 21, 'branch 2 line === 21')
  r.check(
    b0.children.some((c) => c.kind === 'heading' && c.label === '跳级四级标题' && c.line === 13),
    'skipped-level H4 cleanly attached under H2 with exact line 13',
  )
  r.check(
    b0.children.some((c) => c.kind === 'item' && c.label === 'UTF-8 字节区间' && c.line === 6),
    'list leaf item attached under owning heading with exact line 6',
  )
  r.check(
    b1.children.some((c) => c.kind === 'heading' && c.label === '跳级五级标题' && c.line === 17),
    'skipped-level H5 cleanly attached under H2 with exact line 17',
  )

  // 7. Deterministic Horizontal Layout + Collapse / Expand hidden count
  const expanded = layoutMindmapTree(root, new Set())
  r.eq(expanded.nodes.length, expanded.totalNodeCount, 'expanded layout renders all nodes')
  r.eq(expanded.edges.length, expanded.nodes.length - 1, 'tree edge count === visible nodes - 1')
  const allFinite =
    expanded.nodes.every(
      (n) =>
        Number.isFinite(n.x) &&
        Number.isFinite(n.y) &&
        Number.isFinite(n.width) &&
        Number.isFinite(n.height) &&
        n.width > 0 &&
        n.height > 0,
    ) &&
    Number.isFinite(expanded.bounds.width) &&
    Number.isFinite(expanded.bounds.height) &&
    expanded.edges.every((e) => e.d.includes(' C ') && !e.d.includes('NaN'))
  r.check(allFinite, 'all layout node coordinates, bounds, and cubic Bezier paths are strictly finite (zero NaN)')

  const collapsed = layoutMindmapTree(root, new Set([b2.id]))
  const b2Node = collapsed.nodes.find((n) => n.id === b2.id)
  r.eq(b2Node?.collapsed, true, 'collapsed branch marked collapsed === true')
  r.eq(b2Node?.hiddenDescendantCount, 3, 'collapsed branch reports hiddenDescendantCount === 3 (+3 badge)')
  r.eq(collapsed.nodes.length, expanded.nodes.length - 3, 'collapsing hides exactly 3 descendant nodes')
}

const out = r.done(Math.round(t0() - start))
if (!out.ok) process.exit(1)
