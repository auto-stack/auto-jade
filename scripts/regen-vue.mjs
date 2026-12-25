#!/usr/bin/env node
// regen-vue.mjs — vue 生成链一键重建（裸 strict 生成 + 残余补件）。
//
//   gen（auto build -r vue --gen-only，strict）→ 标量契约断言 →
//   残余补件 → engine dist 新鲜度卫兵 → pnpm install → pnpm build
//
// 补件链退役（2026-09-21，照 auto-edit d845e54 先例）：上游 auto-lang
// PLAN-671 r1+Phase 2 全周期 delivered（工具链 v0.4.2-1652+，本仓复验
// 同版）后生成器自备——natives.d.ts + natives.ts 声明层/条件抛错桩
// （①+P2）、store 自调别名内联（③）、ref<number>(-1) int 负初值、
// button text variant（⑥）、menubar 族 schema 吸收 = strict 零 S001
// （附b，--lenient 摘除）、多段插值单段安全（附a）；PLAN-646 gen-only
// 流写真值 auto-sources.ts + vite-env.d.ts。D-10 tab 双分支在 671 新
// 发射形态 + vue-tsc 2.2.12 下零报错——v-for 拆分补件与版本钉（②c/②d）
// 一并退役。历史形态见 git 历史（503e9bd 及此前）。
//
// 二批退役（PLAN-002 T-01 执行期，工具链 1652→1784 实测）：tree
// JSON.parse 补件（原残余②）——1784 ts_adapter 对 json.to_value 原生
// 发射 JSON.parse（裸 gen-only 实证），pattern 断言 fail 后按 protocol
// 撤除。
//
// 残余补件（非上游清偿面；pattern 断言，形态变化即 fail 按实重审）：
//   1. vm-natives.ts 运行期垫片——auto-jade vue 轨运行期语义面：dialog_*
//      取消语义（"" = 取消）、Process.exit/__vmOnly no-op（QuitSaveClose
//      落盘后终止在 vue 收敛为无害 no-op）、console_* 聚合（ConsolePanel
//      真数据）。上游 682 F3 后 natives.ts R-tier 带先到先得守卫，垫片
//      后装语义稳定（parity-ledger D-13）
//   2. tabs.value.remove → splice——生成器 R010 直通缺口（上游未清偿，
//      auto-edit 同源在案；类型面 any 无感、vue 轨运行期地雷，e2e
//      断言域外）——上游修复后 pattern 断言 fail 提示撤除
//
// 三批退役（2026-09-22 回执步，上游 PLAN-682 全周期 delivered 合入
// master、主检出 exe = v0.4.2-1914-g56bfaf1fc）：③编辑器 :key 绑回
// （1914 原生直发 :key="store.active_key"，含合并期修复 F-682-M1 布局
// 臂双 :key 根修 6830b0b2b）；④孤儿 dep-demo 清理（gen-only 物化扫描
// 落地，popover 冷删即重物化）。快照投影双态（D-18）同步终结。
//
// vue 面 = 纯生成物（gen/ 不入库）：auto-jade 无手写 vue 文件，不走
// demo/jade 的 deploy-into-src 步（零 committed 漂移面）。

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const AUTO_EXE = process.env.AUTO_EXE ?? 'auto'
const ENGINE_ROOT =
  process.env.AUTO_JADE_ENGINE_ROOT ??
  path.resolve(repoRoot, '..', 'auto-down', 'autodown', 'packages', 'engine')
const ENGINE_DIST_GUARD = path.join(ENGINE_ROOT, 'scripts', 'assert-dist-fresh.mjs')
const vueDir = path.join(repoRoot, 'gen', 'front', 'vue')
const apiTs = path.join(vueDir, 'src', 'lib', 'api.ts')

const run = (cmd, args, opts = {}) => {
  // shell:true 仅为 pnpm（.cmd shim）；带空格路径的 exe/node 必须 argv 直传
  const useShell = opts.shell ?? false
  console.log(`[regen-vue] ${cmd} ${args.join(' ')}`)
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: useShell, ...opts })
  if (r.status !== 0) {
    console.error(`[regen-vue] FAIL: ${cmd} ${args.join(' ')} (exit ${r.status})`)
    process.exit(1)
  }
}

// ① 生成（围栏：优先使用 AUTO_UI_TOOL_BIN gen-vue，缺省走 AUTO_EXE build -r vue --gen-only）
if (process.env.AUTO_UI_TOOL_BIN) {
  run(process.env.AUTO_UI_TOOL_BIN, ['gen-vue', repoRoot], { cwd: repoRoot })
} else {
  run(AUTO_EXE, ['build', '-r', 'vue', '--gen-only'], { cwd: repoRoot })
}

// ② 标量契约断言（PLAN-001 换基后契约全标量，PLAN-081 时代四缺口
// 补丁随旧契约退役；此断言守"生成器读了陈旧源"类回归——D-04）
{
  const src = fs.readFileSync(apiTs, 'utf8')
  const leftovers = [
    '/api/wiki/{*path}',
    'List<',
    'JsonAny',
    'frontmatter: map,',
  ].filter((pat) => src.includes(pat))
  if (leftovers.length > 0) {
    throw new Error(`[regen-vue] 旧契约残留出现在生成的 api.ts：${leftovers.join(' / ')}——生成器读了陈旧源？`)
  }
  console.log('[regen-vue] api.ts 标量契约断言通过')
}

// ②b 补件 1：vm-natives.ts 运行期垫片 + main.ts 注入（须在生成器
// './lib/natives' 抛错桩之前 import——natives.ts 先到先得跳过已装名）。
// 类型面由生成器 natives.d.ts 自备（671）；此处只装运行期实现：
// console_log 聚合 → console_lines 回读（vue 侧 ConsolePanel 真数据）、
// file_basename、dialog_* 返回 ""=取消、Process.exit no-op。
const vmNatives = path.join(vueDir, 'src', 'vm-natives.ts')
fs.writeFileSync(
  vmNatives,
  [
    '// vm-natives.ts — vm 宿主内建运行期垫片（PLAN-001 T-04；类型面见生成器 natives.d.ts）',
    'import { extractDocumentOutline, resolveAnchorTargets } from "@autodown/engine/editor"',
    'const __consoleBuf: string[] = []',
    'globalThis.console_log = (...args: any[]) => {',
    '  const line = args.map((a) => String(a)).join(" ")',
    '  __consoleBuf.push(line)',
    '  if (__consoleBuf.length > 200) __consoleBuf.shift()',
    '  if (line.startsWith("ctx-copy-path: ")) {',
    '    ;(globalThis as any).__autoJadeCopyText?.(line.slice("ctx-copy-path: ".length))',
    '  }',
    '  console.log("[vm]", ...args)',
    '}',
    'globalThis.console_lines = () => __consoleBuf.join("\\n");',
    'globalThis.console_clear = () => { __consoleBuf.length = 0 };',
    'globalThis.file_basename = (p: string) => String(p).replace(/\\\\/g, "/").split("/").filter(Boolean).pop() ?? "";',
    '// 文件对话框在浏览器宿主无阻塞式对应（vue 运行期限制，登记 README）：返回 "" = 取消。',
    'globalThis.dialog_open = () => "";',
    'globalThis.dialog_save = () => "";',
    '// Process/__vmOnly 走 any 局部变量赋值——natives.d.ts 已 declare 全局',
    '// 常量形态（671 对象形态声明层），直赋会撞全局声明的类型上下文',
    '//（TS2349 实证）。',
    'const __g = globalThis as any',
    '__g.__autoDownOutlineEngine = { extractDocumentOutline, resolveAnchorTargets }',
    '__g["Process"] = {',
    '  exit: (code = 0) => { console.warn("[vm] Process.exit(" + code + ") no-op in vue") },',
    '}',
    '__g["__vmOnly"] = (name: string, ...args: unknown[]) => {',
    '  console.warn("[vm] VM-only native " + name + " no-op in vue")',
    '}',
    '// 1784 起 VM-only 原语经 __vmOnly(name, ...args) 路由发射（R010）——',
    '// 垫片接为 no-op（QuitSaveClose 的 Process.exit 落盘后终止语义在 vue',
    '// 收敛为无害 no-op，e2e 九检查 9 依赖）。',
    '(globalThis as any).__vmOnly = (name: string, ...args: unknown[]) => {',
    '  console.warn("[vm] VM-only native " + name + " no-op in vue")',
    '}',
    '// PLAN-050: Vue 浏览器真实文件导入（File API）、真实 Blob 下载副本与拖放桥。',
    '// 明确区分浏览器导出副本与原生路径写回，从不伪报已保存。',
    'if (typeof document !== "undefined" && typeof window !== "undefined") {',
    '  const ensureImportInput = () => {',
    '    let el = document.getElementById("auto-jade-web-import") as HTMLInputElement | null',
    '    if (!el) {',
    '      el = document.createElement("input")',
    '      el.id = "auto-jade-web-import"',
    '      el.type = "file"',
    '      el.accept = ".md,.ad,text/markdown,text/plain"',
    '      el.multiple = true',
    '      el.style.display = "none"',
    '      el.addEventListener("change", async () => {',
    '        const files = Array.from(el?.files ?? [])',
    '        const st = (globalThis as any).__autoJadeStore',
    '        for (const f of files) {',
    '          const text = await f.text()',
    '          st?.WebImportLoad?.(f.name, text)',
    '        }',
    '        if (el) el.value = ""',
    '      })',
    '      const mount = () => { if (!el!.isConnected && document.body) document.body.appendChild(el!) }',
    '      if (document.body) mount()',
    '      else window.addEventListener("DOMContentLoaded", mount, { once: true })',
    '    }',
    '    return el',
    '  }',
    '  ensureImportInput()',
    '  __g.__autoJadeTriggerImport = () => {',
    '    const el = ensureImportInput()',
    '    el.value = ""',
    '    el.click()',
    '  }',
    '  __g.__autoJadeTriggerExport = (filename: string, content: string) => {',
    '    const name = filename || "untitled.md"',
    '    const blob = new Blob([content], { type: "text/plain;charset=utf-8" })',
    '    const url = URL.createObjectURL(blob)',
    '    const a = document.createElement("a")',
    '    a.href = url',
    '    a.download = name',
    '    a.style.display = "none"',
    '    document.body.appendChild(a)',
    '    a.click()',
    '    setTimeout(() => { a.remove(); URL.revokeObjectURL(url) }, 1000)',
    '  }',
    '  window.addEventListener("dragover", (e) => { e.preventDefault() })',
    '  window.addEventListener("drop", async (e) => {',
    '    e.preventDefault()',
    '    const st = (globalThis as any).__autoJadeStore',
    '    const dt = e.dataTransfer',
    '    if (!dt || !st) return',
    '    const rawPaths = dt.getData("text/x-auto-jade-path")',
    '    if (rawPaths) {',
    '      for (const line of rawPaths.replace(/\\r/g, "").split("\\n")) {',
    '        const p = line.trim()',
    '        if (p) await st.Open?.(p)',
    '      }',
    '      return',
    '    }',
    '    const files = Array.from(dt.files ?? [])',
    '    for (const f of files) {',
    '      if (/\\.(md|ad)$/i.test(f.name)) {',
    '        const text = await f.text()',
    '        st.WebImportLoad?.(f.name, text)',
    '      } else {',
    '        await __g.__autoJadeHandleAssetFile?.(f)',
    '      }',
    '    }',
    '  })',
    '  // PLAN-049: CodeEditor mount -> restore per-tab view state; docked Find bar Escape/Shift+Enter/autofocus.',
    '  __g.__autoJadeOnEditorMounted = (key: string, gen: number) => {',
    '    const st = (globalThis as any).__autoJadeStore',
    '    if (st && typeof st.RestoreTabViewState === "function") {',
    '      st.RestoreTabViewState(key, gen)',
    '    }',
    '  }',
    '  __g.__autoJadeFocusDocFind = () => {',
    '    setTimeout(() => {',
    '      const inp = document.querySelector(\'.doc-find-bar input[placeholder="查找…"]\') as HTMLInputElement | null',
    '      if (inp) { inp.focus(); inp.select() }',
    '    }, 0)',
    '  }',
    '  window.addEventListener("keydown", (e) => {',
    '    if (e.isComposing || e.keyCode === 229) return',
    '    const st = (globalThis as any).__autoJadeStore',
    '    if (!st) return',
    '    const tabCnt = st.tab_count?.value ?? st.tab_count ?? 0',
    '    // Intercept Ctrl+F / Ctrl+H in capture phase before CodeMirror searchKeymap can hijack Ctrl+F.',
    '    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && tabCnt > 0) {',
    '      const k = e.key.toLowerCase()',
    '      if (k === "f" || k === "h") {',
    '        e.preventDefault()',
    '        e.stopPropagation()',
    '        st.DocFindOpen?.(k === "h")',
    '        return',
    '      }',
    '    }',
    '    const openVal = st.doc_find_open?.value ?? st.doc_find_open',
    '    if (!openVal) return',
    '    if (e.key === "Escape" && !e.defaultPrevented) {',
    '      if (document.querySelector(\'[data-lossless-slash-menu="true"], [data-lossless-block-menu="true"]\')) {',
    '        return',
    '      }',
    '      e.preventDefault()',
    '      st.DocFindClose?.()',
    '      return',
    '    }',
    '    if (e.key === "Enter" && e.shiftKey) {',
    '      const t = e.target as HTMLElement | null',
    '      if (t && t.closest && t.closest(".doc-find-bar")) {',
    '        e.preventDefault()',
    '        e.stopPropagation()',
    '        st.DocFindPrev?.()',
    '      }',
    '    }',
    '  }, true)',
    '  // PLAN-054: Relative image resolver (scoped backend /api/asset_read; zero auto-fetch for remote URLs),',
    '  // clipboard image paste, file picker & attachment drop bridge.',
    '  const arrayBufToBase64 = (buf: ArrayBuffer): string => {',
    '    const bytes = new Uint8Array(buf)',
    '    let bin = ""',
    '    const chunk = 0x8000',
    '    for (let i = 0; i < bytes.length; i += chunk) {',
    '      bin += String.fromCharCode(...bytes.subarray(i, i + chunk))',
    '    }',
    '    return btoa(bin)',
    '  }',
    '  const sha256Hex = async (buf: ArrayBuffer): Promise<string> => {',
    '    try {',
    '      if (typeof crypto !== "undefined" && crypto.subtle) {',
    '        const dig = await crypto.subtle.digest("SHA-256", buf)',
    '        return Array.from(new Uint8Array(dig)).map((b) => b.toString(16).padStart(2, "0")).join("")',
    '      }',
    '    } catch {}',
    '    return ""',
    '  }',
    '  __g.__autoJadeHandleAssetFile = async (f: File) => {',
    '    const st = (globalThis as any).__autoJadeStore',
    '    if (!st || !f) return',
    '    const buf = await f.arrayBuffer()',
    '    const b64 = arrayBufToBase64(buf)',
    '    const sha = await sha256Hex(buf)',
    '    const name = f.name && f.name.trim() ? f.name : (f.type === "image/jpeg" ? "pasted-image.jpg" : "pasted-image.png")',
    '    const isImg = /^image\\//i.test(f.type) || /\\.(png|jpe?g)$/i.test(name)',
    '    await st.AssetPrepare?.(name, b64, sha, isImg)',
    '  }',
    '  const ensureAssetPicker = () => {',
    '    let el = document.getElementById("auto-jade-asset-picker") as HTMLInputElement | null',
    '    if (!el) {',
    '      el = document.createElement("input")',
    '      el.id = "auto-jade-asset-picker"',
    '      el.type = "file"',
    '      el.style.display = "none"',
    '      el.addEventListener("change", async () => {',
    '        const files = Array.from(el?.files ?? [])',
    '        for (const f of files) {',
    '          await __g.__autoJadeHandleAssetFile?.(f)',
    '        }',
    '        if (el) el.value = ""',
    '      })',
    '      const mount = () => { if (!el!.isConnected && document.body) document.body.appendChild(el!) }',
    '      if (document.body) mount()',
    '      else window.addEventListener("DOMContentLoaded", mount, { once: true })',
    '    }',
    '    return el',
    '  }',
    '  ensureAssetPicker()',
    '  __g.__autoJadeTriggerAssetPick = () => {',
    '    const el = ensureAssetPicker()',
    '    el.value = ""',
    '    el.click()',
    '  }',
    '  window.addEventListener("paste", async (e: ClipboardEvent) => {',
    '    const items = Array.from(e.clipboardData?.items ?? [])',
    '    for (const it of items) {',
    '      if (it.kind === "file" && /^image\\//i.test(it.type)) {',
    '        const f = it.getAsFile()',
    '        if (f) {',
    '          e.preventDefault()',
    '          await __g.__autoJadeHandleAssetFile?.(f)',
    '          return',
    '        }',
    '      }',
    '    }',
    '  })',
    '  __g.__autodownImageAssetPolicy = {',
    '    allowRemote: false,',
    '    resolveAsset: async (rawSrc: string) => {',
    '      const st = (globalThis as any).__autoJadeStore',
    '      const docPath = String(st?.active_path?.value ?? "")',
    '      try {',
    '        const res = await fetch("/api/asset_read", {',
    '          method: "POST",',
    '          headers: { "content-type": "application/json" },',
    '          body: JSON.stringify({ doc_path: docPath, href: rawSrc }),',
    '        })',
    '        let payload: any = JSON.parse(await res.text())',
    '        if (typeof payload === "string") payload = JSON.parse(payload)',
    '        if (payload && payload.ok && payload.data_b64) {',
    '          return {',
    '            ok: true,',
    '            src: "data:" + (payload.mime || "image/png") + ";base64," + payload.data_b64,',
    '            resolvedPath: payload.resolved_path || rawSrc,',
    '            sha256: payload.sha256 || "",',
    '            mime: payload.mime || "image/png",',
    '          }',
    '        }',
    '        return {',
    '          ok: false,',
    '          errorCode: payload?.error || "load-failed",',
    '          reason: payload?.reason || "文件不存在，原文与替代文本已保留",',
    '        }',
    '      } catch (err: any) {',
    '        return {',
    '          ok: false,',
    '          errorCode: "transport",',
    '          reason: "资源服务不可用，原文与替代文本已保留",',
    '        }',
    '      }',
    '    },',
    '  }',
    '  // PLAN-053: Read-Only Reading Mode zero-write DOM guard (allows selection, Ctrl+C copy, links, outline; blocks paste/cut/delete/typing/Ctrl+S).',
    '  const isEditableInput = (el: EventTarget | null) => {',
    '    const n = el as HTMLElement | null',
    '    if (!n || !n.tagName) return false',
    '    const tag = n.tagName.toLowerCase()',
    '    return tag === "input" || tag === "textarea"',
    '  }',
    '  window.addEventListener("keydown", (e) => {',
    '    const st = (globalThis as any).__autoJadeStore',
    '    if (!st) return',
    '    const isRead = Boolean(st.read_mode?.value ?? st.read_mode)',
    '    if (!isRead) return',
    '    if (isEditableInput(e.target)) return',
    '    const k = e.key.toLowerCase()',
    '    const mod = e.ctrlKey || e.metaKey',
    '    if (mod && !e.altKey && !e.shiftKey && k === "c") {',
    '      // Allow native copy + also mirror into bridge for reliable clipboard access.',
    '      ;(globalThis as any).__autoEditorBridge?.readModeCopy?.()',
    '      return',
    '    }',
    '    if (mod && !e.altKey && !e.shiftKey && k === "a") {',
    '      e.preventDefault()',
    '      ;(globalThis as any).__autoEditorBridge?.readModeSelectAll?.()',
    '      return',
    '    }',
    '    if (mod && !e.altKey && !e.shiftKey && k === "s") {',
    '      e.preventDefault()',
    '      e.stopPropagation()',
    '      st.Save?.()',
    '      return',
    '    }',
    '    if (mod && !e.altKey && (k === "v" || k === "x" || k === "z" || k === "y")) {',
    '      e.preventDefault()',
    '      e.stopPropagation()',
    '      if (k === "v") st.ActPaste?.()',
    '      else if (k === "x") st.ActCut?.()',
    '      else if (k === "z") st.ActUndo?.()',
    '      else if (k === "y") st.ActRedo?.()',
    '      return',
    '    }',
    '    if (!mod && !e.altKey && (e.key === "Backspace" || e.key === "Delete" || e.key === "Enter" || e.key.length === 1)) {',
    '      e.preventDefault()',
    '      e.stopPropagation()',
    '      if (st.edits_refused && typeof st.edits_refused === "object" && "value" in st.edits_refused) {',
    '        st.edits_refused.value = (st.edits_refused.value || 0) + 1',
    '      }',
    '    }',
    '  }, true)',
    '  for (const evName of ["paste", "cut", "beforeinput"]) {',
    '    window.addEventListener(evName, (e) => {',
    '      const st = (globalThis as any).__autoJadeStore',
    '      if (!st) return',
    '      const isRead = Boolean(st.read_mode?.value ?? st.read_mode)',
    '      if (!isRead || isEditableInput(e.target)) return',
    '      e.preventDefault()',
    '      e.stopPropagation()',
    '      if (st.edits_refused && typeof st.edits_refused === "object" && "value" in st.edits_refused) {',
    '        st.edits_refused.value = (st.edits_refused.value || 0) + 1',
    '      }',
    '    }, true)',
    '  }',
    '  // PLAN-056 / PLAN-058: Responsive viewport watcher, clamped sidebar CSS width variables, 1px drag sash, context menu, typography CSS vars & Escape focus return.',
    '  const ensureLayoutStyle = () => {',
    '    if (document.getElementById("auto-jade-layout-css")) return',
    '    const stEl = document.createElement("style")',
    '    stEl.id = "auto-jade-layout-css"',
    '    stEl.textContent = [',
    '      ".jade-left-sidebar { width: var(--jade-left-w, 240px); min-width: 180px; max-width: 420px; }",',
    '      ".jade-right-sidebar { width: var(--jade-right-w, 260px); min-width: 180px; max-width: 420px; }",',
    '      ".jade-narrow-drawer { width: min(280px, calc(100vw - 48px)); }",',
    '      ".jade-sash { width: 6px; margin-left: -3px; margin-right: -3px; cursor: col-resize; position: relative; z-index: 20; }",',
    '      ".jade-sash .jade-sash-line { width: 1px; height: 100%; transition: background-color 150ms ease, width 150ms ease; }",',
    '      ".jade-sash:hover .jade-sash-line, .jade-sash.jade-sash-dragging .jade-sash-line { width: 2px; background-color: hsl(var(--primary) / 0.65); }",',
    '      ".jade-ctx-menu { left: var(--jade-ctx-x, 120px); top: var(--jade-ctx-y, 120px); }",',
    '      ".jade-canvas-readable .cm-scroller { justify-content: center; }",',
    '      ".jade-canvas-readable .cm-gutters { background-color: transparent !important; border-right: 1px solid hsl(var(--border) / 0.35) !important; opacity: 0.55; padding-top: 20px; }",',
    '      ".jade-canvas-readable .cm-content { flex: 0 1 720px !important; max-width: 720px; width: 100%; padding: 20px 28px; }",',
    '      ".jade-canvas-readable .cm-activeLine { background-color: hsl(var(--accent) / 0.45) !important; border-radius: 4px; }",',
    '      ".jade-canvas-full .cm-content { flex: 1 1 auto; max-width: none; width: 100%; padding: 16px 20px; }",',
    '      ".jade-canvas-readable .jade-read-inner { max-width: 720px; margin-left: auto; margin-right: auto; }",',
    '      ".jade-canvas-full .jade-read-inner { max-width: none; }",',
    '      ".jade-rich-inner { width: 100%; max-width: none; font-size: var(--jade-editor-font-size, 16px); line-height: var(--jade-editor-line-height, 1.75); font-family: var(--jade-editor-font-family, inherit); }",',
    '      ".jade-rich-inner .autodown-editor { border: none; border-radius: 0; background: transparent; }",',
    '      ".jade-rich-inner .autodown-editor-content { font-size: var(--jade-editor-font-size, 16px); line-height: var(--jade-editor-line-height, 1.75); font-family: var(--jade-editor-font-family, inherit); }",',
    '      ".jade-canvas-readable .jade-rich-inner .autodown-lossless-editor { max-width: 760px; margin-left: auto; margin-right: auto; }",',
    '      ".jade-canvas-full .jade-rich-inner .autodown-lossless-editor { max-width: none; }",',
    '      ".jade-read-inner { font-size: var(--jade-editor-font-size, 16px); line-height: var(--jade-editor-line-height, 1.75); font-family: var(--jade-editor-font-family, inherit); }",',
    '    ].join("\\n")',
    '    const mount = () => { if (document.head && !stEl.isConnected) document.head.appendChild(stEl) }',
    '    if (document.head) mount()',
    '    else window.addEventListener("DOMContentLoaded", mount, { once: true })',
    '  }',
    '  ensureLayoutStyle()',
    '  // PLAN-058: Real-time CodeMirror 6 cursor (1-based line, col) bridge -> EditorStore.',
    '  __g.__autoJadeOnCursorChange = (key: string, line: number, col: number) => {',
    '    const st = (globalThis as any).__autoJadeStore',
    '    if (!st) return',
    '    const activeKey = String(st.active_key?.value ?? st.active_key ?? "")',
    '    if (activeKey && activeKey === key) {',
    '      st.CursorUpdate?.(line, col)',
    '    }',
    '  }',
    '  // PLAN-058: Sync typography CSS variables without remounting editor or bumping rev.',
    '  const syncTypoVars = () => {',
    '    const st = (globalThis as any).__autoJadeStore',
    '    if (!st || typeof document === "undefined") return',
    '    const fs = Math.min(20, Math.max(14, Number(st.typo_font_size?.value ?? st.typo_font_size ?? 16)))',
    '    const lh100 = Math.min(190, Math.max(150, Number(st.typo_line_height_x100?.value ?? st.typo_line_height_x100 ?? 175)))',
    '    const ff = String(st.typo_font_family?.value ?? st.typo_font_family ?? "sans")',
    '    const ffStack = ff === "serif"',
    '      ? \'Georgia, "Noto Serif SC", "Songti SC", "STSong", serif\'',
    '      : (ff === "mono"',
    '        ? \'"JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace\'',
    '        : \'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif\')',
    '    document.documentElement.style.setProperty("--jade-editor-font-size", fs + "px")',
    '    document.documentElement.style.setProperty("--jade-editor-line-height", String(Number((lh100 / 100).toFixed(2))))',
    '    document.documentElement.style.setProperty("--jade-editor-font-family", ffStack)',
    '  }',
    '  __g.__autoJadeSyncTypoVars = syncTypoVars',
    '  __g.__autoJadeCopyText = (text: string) => {',
    '    __g.__autoJadeLastCopied = text',
    '    try { navigator.clipboard?.writeText?.(text).catch(() => {}) } catch {}',
    '  }',
    '  // PLAN-058: 1px Draggable Split Sash pointer events (smooth drag preview, single persist on pointerup).',
    '  let sashDrag: { side: "left" | "right"; startX: number; startW: number; el: HTMLElement; lastW: number } | null = null',
    '  window.addEventListener("pointerdown", (e: PointerEvent) => {',
    '    if (e.button !== 0) return',
    '    const t = e.target as HTMLElement | null',
    '    const sash = t?.closest?.(".jade-sash-left, .jade-sash-right") as HTMLElement | null',
    '    if (!sash) return',
    '    const st = (globalThis as any).__autoJadeStore',
    '    if (!st) return',
    '    e.preventDefault()',
    '    const side: "left" | "right" = sash.classList.contains("jade-sash-left") ? "left" : "right"',
    '    const curW = side === "left" ? Number(st.left_width?.value ?? 240) : Number(st.right_width?.value ?? 260)',
    '    sashDrag = { side, startX: e.clientX, startW: curW, el: sash, lastW: curW }',
    '    sash.classList.add("jade-sash-dragging")',
    '    try { sash.setPointerCapture?.(e.pointerId) } catch {}',
    '    document.body.style.cursor = "col-resize"',
    '    document.body.style.userSelect = "none"',
    '  }, true)',
    '  window.addEventListener("pointermove", (e: PointerEvent) => {',
    '    if (!sashDrag) return',
    '    const st = (globalThis as any).__autoJadeStore',
    '    if (!st) return',
    '    const { w: vw } = readLogicalViewport()',
    '    const bp = vw >= 1200 ? "wide" : (vw >= 900 ? "compact" : "narrow")',
    '    const maxBar = bp === "compact" ? 300 : 420',
    '    const delta = sashDrag.side === "left" ? (e.clientX - sashDrag.startX) : (sashDrag.startX - e.clientX)',
    '    const otherW = sashDrag.side === "left"',
    '      ? (Boolean(st.right_open?.value ?? st.right_open) ? Number(st.right_width?.value ?? 260) : 0)',
    '      : (Boolean(st.left_open?.value ?? st.left_open) ? Number(st.left_width?.value ?? 240) : 0)',
    '    const maxByBudget = Math.max(180, vw - 360 - otherW)',
    '    const nextW = Math.round(Math.min(maxBar, maxByBudget, Math.max(180, sashDrag.startW + delta)))',
    '    sashDrag.lastW = nextW',
    '    document.documentElement.style.setProperty(sashDrag.side === "left" ? "--jade-left-w" : "--jade-right-w", nextW + "px")',
    '    st.LayoutWidthPreview?.(sashDrag.side, nextW)',
    '  }, true)',
    '  const finishSashDrag = () => {',
    '    if (!sashDrag) return',
    '    const { side, el, lastW } = sashDrag',
    '    sashDrag = null',
    '    el.classList.remove("jade-sash-dragging")',
    '    document.body.style.cursor = ""',
    '    document.body.style.userSelect = ""',
    '    const st = (globalThis as any).__autoJadeStore',
    '    st?.LayoutWidthSet?.(side, lastW)',
    '  }',
    '  window.addEventListener("pointerup", finishSashDrag, true)',
    '  window.addEventListener("pointercancel", finishSashDrag, true)',
    '  // PLAN-058: Real right-click context menu for File Tree rows and Tab Bar items with viewport clamping.',
    '  window.addEventListener("contextmenu", (e: MouseEvent) => {',
    '    const t = e.target as HTMLElement | null',
    '    const app = (globalThis as any).__autoJadeApp',
    '    const st = (globalThis as any).__autoJadeStore',
    '    if (!t || !app || !st) return',
    '    const treeRow = t.closest?.(".jade-tree-row") as HTMLElement | null',
    '    if (treeRow) {',
    '      e.preventDefault()',
    '      e.stopPropagation()',
    '      const allRows = Array.from(document.querySelectorAll(".jade-tree-row"))',
    '      const idx = allRows.indexOf(treeRow)',
    '      const ftRows = app.ft_rows?.value ?? app.ft_rows ?? []',
    '      const item = idx >= 0 ? ftRows[idx] : null',
    '      const target = String(item?.id ?? "")',
    '      if (!target) return',
    '      const kind = treeRow.classList.contains("jade-tree-dir") ? "dir" : "file"',
    '      const vw = window.innerWidth || 1440',
    '      const vh = window.innerHeight || 900',
    '      const x = Math.max(8, Math.min(Math.round(e.clientX), vw - 216))',
    '      const y = Math.max(8, Math.min(Math.round(e.clientY), vh - 220))',
    '      document.documentElement.style.setProperty("--jade-ctx-x", x + "px")',
    '      document.documentElement.style.setProperty("--jade-ctx-y", y + "px")',
    '      app.CtxOpen?.(kind, target, -1, x, y)',
    '      return',
    '    }',
    '    const tabItem = t.closest?.(".jade-tab-item") as HTMLElement | null',
    '    if (tabItem) {',
    '      e.preventDefault()',
    '      e.stopPropagation()',
    '      const allTabs = Array.from(document.querySelectorAll(".jade-tab-item"))',
    '      const idx = allTabs.indexOf(tabItem)',
    '      const tabs = st.tabs?.value ?? st.tabs ?? []',
    '      const tabObj = idx >= 0 ? tabs[idx] : null',
    '      if (!tabObj) return',
    '      const target = String(tabObj.path ?? "")',
    '      const vw = window.innerWidth || 1440',
    '      const vh = window.innerHeight || 900',
    '      const x = Math.max(8, Math.min(Math.round(e.clientX), vw - 216))',
    '      const y = Math.max(8, Math.min(Math.round(e.clientY), vh - 220))',
    '      document.documentElement.style.setProperty("--jade-ctx-x", x + "px")',
    '      document.documentElement.style.setProperty("--jade-ctx-y", y + "px")',
    '      app.CtxOpen?.("tab", target, idx, x, y)',
    '      return',
    '    }',
    '  }, true)',
  '  const readLogicalViewport = () => {',
    '    const zRaw = parseFloat(getComputedStyle(document.documentElement).zoom || "1")',
    '    const z = Number.isFinite(zRaw) && zRaw >= 0.5 && zRaw <= 3 ? zRaw : 1',
    '    const rawW = document.documentElement.clientWidth || window.innerWidth || 1440',
    '    const rawH = document.documentElement.clientHeight || window.innerHeight || 900',
    '    return { w: Math.max(320, Math.round(rawW / z)), h: Math.max(240, Math.round(rawH / z)) }',
    '  }',
    '  const applyClampedCssWidths = () => {',
    '    const st = (globalThis as any).__autoJadeStore',
    '    if (!st || typeof document === "undefined") return',
    '    const { w: vw } = readLogicalViewport()',
    '    const bp = vw >= 1200 ? "wide" : (vw >= 900 ? "compact" : "narrow")',
    '    const maxBar = bp === "compact" ? 300 : 420',
    '    const lo = Boolean(st.left_open?.value ?? st.left_open)',
    '    const ro = Boolean(st.right_open?.value ?? st.right_open)',
    '    let lw = Math.min(maxBar, Math.max(180, Number(st.left_width?.value ?? st.left_width ?? 240)))',
    '    let rw = Math.min(maxBar, Math.max(180, Number(st.right_width?.value ?? st.right_width ?? 260)))',
    '    if (bp !== "narrow") {',
    '      const budget = Math.max(0, vw - 320)',
    '      if (lo && ro && lw + rw > budget) {',
    '        const half = Math.max(180, Math.floor(budget / 2))',
    '        lw = Math.min(lw, half)',
    '        rw = Math.min(rw, Math.max(180, budget - lw))',
    '      } else if (lo && lw > budget) {',
    '        lw = Math.max(180, Math.min(lw, budget))',
    '      } else if (ro && rw > budget) {',
    '        rw = Math.max(180, Math.min(rw, budget))',
    '      }',
    '    }',
    '    document.documentElement.style.setProperty("--jade-left-w", lw + "px")',
    '    document.documentElement.style.setProperty("--jade-right-w", rw + "px")',
    '  }',
    '  __g.__autoJadeSyncLayoutVars = applyClampedCssWidths',
    '  const syncViewport = () => {',
    '    const st = (globalThis as any).__autoJadeStore',
    '    const { w, h } = readLogicalViewport()',
    '    if (st && typeof st.ViewportUpdate === "function") {',
    '      st.ViewportUpdate(w, h)',
    '    }',
    '    applyClampedCssWidths()',
    '  }',
    '  __g.__autoJadeSyncViewport = syncViewport',
    '  window.addEventListener("resize", syncViewport)',
    '  window.addEventListener("mousedown", (e) => {',
    '    const t = e.target as HTMLElement | null',
    '    if (t && t.closest && (t.closest(".jade-drawer-backdrop, .jade-drawer-close, .jade-left-close, .jade-right-close, .jade-focus-exit, .jade-ctx-menu, .jade-typo-popover, .jade-ribbon, .jade-sash") || (e.button === 2 && t.closest(".jade-tree-row, .jade-tab-item")))) {',
    '      e.preventDefault()',
    '    }',
    '    const app = (globalThis as any).__autoJadeApp',
    '    const st = (globalThis as any).__autoJadeStore',
    '    if (app && Boolean(app.ctx_open?.value ?? app.ctx_open)) {',
    '      if (!t?.closest?.(".jade-ctx-menu")) {',
    '        app.CtxClose?.()',
    '      }',
    '    }',
    '    if (st && Boolean(st.typo_popover_open?.value ?? st.typo_popover_open)) {',
    '      if (!t?.closest?.(".jade-typo-popover, .jade-ribbon-typo, .jade-btn-typo-toggle")) {',
    '        st.TypoClose?.()',
    '      }',
    '    }',
    '  }, true)',
    '  window.addEventListener("keydown", (e) => {',
    '    if (e.isComposing || e.keyCode === 229) return',
    '    const st = (globalThis as any).__autoJadeStore',
    '    const app = (globalThis as any).__autoJadeApp',
    '    if (!st) return',
    '    if (e.key === "F11" && !e.ctrlKey && !e.metaKey && !e.altKey) {',
    '      e.preventDefault()',
    '      e.stopPropagation()',
    '      st.FocusModeToggle?.()',
    '      return',
    '    }',
    '    if (e.key === "Escape" && !e.defaultPrevented) {',
    '      if (document.querySelector(\'[data-lossless-slash-menu="true"], [data-lossless-block-menu="true"]\')) {',
    '        return',
    '      }',
    '      if (app && Boolean(app.ctx_open?.value ?? app.ctx_open)) {',
    '        e.preventDefault()',
    '        e.stopPropagation()',
    '        app.CtxClose?.()',
    '        return',
    '      }',
    '      if (Boolean(st.typo_popover_open?.value ?? st.typo_popover_open)) {',
    '        e.preventDefault()',
    '        e.stopPropagation()',
    '        st.TypoClose?.()',
    '        return',
    '      }',
    '      const findOpen = Boolean(st.doc_find_open?.value ?? st.doc_find_open)',
    '      if (findOpen) return',
    '      const dialogs = Array.from(document.querySelectorAll(\'[role="dialog"], [role="alertdialog"]\')) as HTMLElement[]',
    '      const hasModal = dialogs.some((el) => {',
    '        const ds = el.getAttribute("data-state")',
    '        if (ds === "closed") return false',
    '        const r = el.getBoundingClientRect()',
    '        return r.width > 0 && r.height > 0',
    '      })',
    '      if (hasModal) return',
    '      const drawer = String(st.narrow_drawer?.value ?? st.narrow_drawer ?? "")',
    '      if (drawer !== "") {',
    '        e.preventDefault()',
    '        e.stopPropagation()',
    '        st.NarrowDrawerClose?.()',
    '        return',
    '      }',
    '      const fm = Boolean(st.focus_mode?.value ?? st.focus_mode)',
    '      if (fm) {',
    '        e.preventDefault()',
    '        e.stopPropagation()',
    '        st.FocusModeSet?.(false)',
    '        return',
    '      }',
    '    }',
    '  }, true)',
    '}',
    '',
  ].join('\n')
)
{
  // 后装注入（PLAN-002 T-01 勘误）：上游 natives.ts 的 R-tier 块为无条件
  // 覆写（先到先得守卫未覆盖 R-tier 实装与 Process）——垫片前置会被压掉
  //（2026-09-21 实探：Process.exit 抛错桩越过 no-op 垫片、console_* 被
  // R-tier 接管）。垫片须排在 './lib/natives' 之后加载即赢。
  const mainTs = path.join(vueDir, 'src', 'main.ts')
  let s = fs.readFileSync(mainTs, 'utf8')
  if (!s.includes('vm-natives')) {
    const anchor = "import './lib/natives'"
    if (s.includes(anchor)) {
      s = s.replace(anchor, anchor + "\nimport './vm-natives'")
    } else {
      s = `import './vm-natives'\n` + s
    }
    fs.writeFileSync(mainTs, s)
  }
}
console.log('[regen-vue] 补件：src/vm-natives.ts 运行期垫片（console 聚合/dialog 取消/no-op exit）+ main.ts 后装注入（压过上游 natives.ts）')

// ②b-2 补件 1 续：store 内联 __vmOnly 抛错桩 → no-op warn——1784 起
// Process.exit 等原语在 store 内联发射为 throw 桩（模块局部函数，全局
// 垫片够不着）；QuitSaveClose 的「落盘后终止」在 vue 收敛为落盘 + 无害
// no-op（e2e 九检查 9 依赖，pageerror 消除）。上游语义化后撤除。
{
  const storeTs = path.join(vueDir, 'src', 'stores', 'useEditorStore.ts')
  let s = fs.readFileSync(storeTs, 'utf8')
  const pat = /function __vmOnly\(name: string, \.\.\.args: any\[\]\): never \{\n  throw new Error\([^\n]*\)\n\}/
  if (!pat.test(s)) throw new Error('[regen-vue] 补件 "vmOnly noop" pattern 未命中——上游发射形态变化，按实重审')
  s = s.replace(
    pat,
    // 注意：store 模块内 `console` 被同名 state 字段遮蔽——注记走 console_log 全局
    "function __vmOnly(name: string, ...args: any[]): void {\n  console_log('[vm] VM-only primitive ' + name + ' no-op in vue')\n}",
  )
  fs.writeFileSync(storeTs, s)
  console.log('[regen-vue] 补件：store __vmOnly 抛错桩 → no-op（Process.exit 终止语义收敛）')
}

// ②c 补件 2：tabs.value.remove → splice（R010 直通，上游未清偿）。
// （原补件 2「tree JSON.parse」随 1784 ts_adapter 原生发射撤除——见头注）
{
  const storeTs = path.join(vueDir, 'src', 'stores', 'useEditorStore.ts')
  let s = fs.readFileSync(storeTs, 'utf8')
  const removes = s.match(/tabs\.value\.remove\([^)]*\)/g)?.length ?? 0
  if (removes === 0) throw new Error('[regen-vue] 补件 "tabs.remove" pattern 未命中——上游已修？撤除本补件')
  s = s.replace(/tabs\.value\.remove\(([^)]*)\)/g, 'tabs.value.splice($1, 1)')
  fs.writeFileSync(storeTs, s)
  console.log(`[regen-vue] 补件：tabs.value.remove→splice ×${removes}`)
}

// ②c-2 补件 3（PLAN-050）：Vue 浏览器真实导出副本与 store 桥注册——
// ExportCopy 触发真实 Blob 下载（绝不伪报已保存），ActWebImport 打开真实
// <input type="file"> 文件选择器。
{
  const storeTs = path.join(vueDir, 'src', 'stores', 'useEditorStore.ts')
  let s = fs.readFileSync(storeTs, 'utf8')
  const expAnchor = "console_log('export-copy: ' + fname);"
  if (!s.includes(expAnchor)) {
    throw new Error('[regen-vue] 补件 "ExportCopy browser download" anchor 未命中')
  }
  s = s.replace(
    expAnchor,
    expAnchor + '\n;(globalThis as any).__autoJadeTriggerExport?.(export_name.value, export_body.value);',
  )
  const useAnchor = "if (__ctx) return __ctx.use('EditorStore', createEditorStore)"
  if (!s.includes(useAnchor)) {
    throw new Error('[regen-vue] 补件 "store bridge registration" anchor 未命中')
  }
  s = s.replace(
    useAnchor,
    "if (__ctx) { const __s = __ctx.use('EditorStore', createEditorStore); (globalThis as any).__autoJadeStore = __s; return __s }",
  )
  const legAnchor = "if (!__legacyEditorStoreHolder.instance) __legacyEditorStoreHolder.instance = createEditorStore()"
  if (!s.includes(legAnchor)) {
    throw new Error('[regen-vue] 补件 "store bridge legacy" anchor 未命中')
  }
  s = s.replace(
    legAnchor,
    legAnchor + '\n  ;(globalThis as any).__autoJadeStore = __legacyEditorStoreHolder.instance',
  )
  const focusAnchor = 'doc_find_focus_seq.value = doc_find_focus_seq.value + 1;'
  if (s.includes(focusAnchor)) {
    s = s.replace(
      focusAnchor,
      focusAnchor + '\n    ;(globalThis as any).__autoJadeFocusDocFind?.();',
    )
  }
  fs.writeFileSync(storeTs, s)

  const appVue = path.join(vueDir, 'src', 'App.vue')
  let a = fs.readFileSync(appVue, 'utf8')
  const impAnchor = 'web_import_seq.value = web_import_seq.value + 1;'
  if (!a.includes(impAnchor)) {
    throw new Error('[regen-vue] 补件 "ActWebImport trigger" anchor 未命中')
  }
  a = a.replace(
    impAnchor,
    impAnchor + '\n  ;(globalThis as any).__autoJadeTriggerImport?.();',
  )
  const assetAnchor = 'asset_pick_seq.value = asset_pick_seq.value + 1;'
  if (!a.includes(assetAnchor)) {
    throw new Error('[regen-vue] 补件 "ActAssetPick trigger" anchor 未命中')
  }
  a = a.replace(
    assetAnchor,
    assetAnchor + '\n  ;(globalThis as any).__autoJadeTriggerAssetPick?.();',
  )
  // PLAN-053 / PLAN-056 / PLAN-058: Auto-sync outline, layout vars, typography vars, clipboard copy & App hooks.
  const plan053AppAnchor = 'onMounted(() => {'
  if (a.includes(plan053AppAnchor)) {
    a = a.replace(
      plan053AppAnchor,
      `watch(() => [store.active_key, store.active_rev], () => { if (store.outline_open || store.read_mode) OutlineRefresh() }, { flush: 'post' })\nwatch(() => [store.left_width, store.right_width, store.left_open, store.right_open, store.viewport_w, store.layout_bp, store.focus_mode], () => { (globalThis as any).__autoJadeSyncLayoutVars?.() }, { flush: 'post', immediate: true })\nwatch(() => [store.typo_readable_width, store.typo_font_size, store.typo_line_height_x100, store.typo_font_family], () => { (globalThis as any).__autoJadeSyncTypoVars?.() }, { flush: 'post', immediate: true })\nwatch(() => ctx_copied_path.value, (v) => { if (v) (globalThis as any).__autoJadeCopyText?.(v) })\nwatch(dark_mode, (v) => { if (!v && typeof document !== 'undefined') { const clean = () => { document.querySelectorAll('#app .jade-left-sidebar, #app .jade-narrow-drawer').forEach((el) => { const st = (el as HTMLElement).style; for (const p of Array.from(st)) { if (p.startsWith('--') && !p.startsWith('--jade-')) st.removeProperty(p) } }) }; clean(); setTimeout(clean, 10) } }, { flush: 'post' })\n;(globalThis as any).__autoJadeApp = { OutlineRefresh, OutlineApply, OutlineJump, OpenWikiLink, OpenDocLink, AnchorJumpActive, outline_rev, outline_rows, outline_stale_dropped, anc_amb_open, anc_amb_rows, dark_mode, ActToggleTheme, ActLeftToggle, ActRightToggle, ActFocusToggle, ActLayoutReset, ft_rows, ctx_open, ctx_kind, ctx_target, ctx_x, ctx_y, ctx_copied_path, CtxOpen, CtxClose, CtxFileMoveTo, ActRibbonTab, ActTypoToggle }\n` + plan053AppAnchor + '\n  ;(globalThis as any).__autoJadeSyncViewport?.();\n  ;(globalThis as any).__autoJadeSyncTypoVars?.();',
    )
  }
  fs.writeFileSync(appVue, a)
  console.log('[regen-vue] 补件：Vue 真实文件导入 (<input type="file">) + 导出副本 (Blob download) 桥接线')
}

// ②c-3 补件 4（PLAN-052）：Vue 受限保真富文本补丁与 CodeMirror 单一历史桥 + 安全回退定位/单次应用桥。
{
  const storeTs = path.join(vueDir, 'src', 'stores', 'useEditorStore.ts')
  let s = fs.readFileSync(storeTs, 'utf8')
  const patchAnchor = "console_log('rich-patch-applied: ' + key + ' [' + String(byte_start) + '..' + String(byte_end) + ']');"
  const patchAnchorAlt = 'console_log("rich-patch-applied: " + key + " [" + String(byte_start) + ".." + String(byte_end) + "]");'
  const patchRe = /console_log\(['"]rich-patch-applied: ['"][^\n;]*\);?/
  if (!patchRe.test(s)) {
    throw new Error('[regen-vue] 补件 "PLAN-052 rich-patch-applied" anchor 未命中')
  }
  s = s.replace(
    patchRe,
    (m) => m + '\n;(globalThis as any).__autoJadeRichBridge?.applyPatch?.(key, prev_body, unit_start, unit_end, insert_text);',
  )
  const goSrcRe = /console_log\(['"]rich-fallback-go-source: ['"][^\n;]*\);?/
  if (!goSrcRe.test(s)) {
    throw new Error('[regen-vue] 补件 "PLAN-052 rich-fallback-go-source" anchor 未命中')
  }
  s = s.replace(
    goSrcRe,
    (m) => m + '\n;setTimeout(() => { (globalThis as any).__autoJadeRichBridge?.revealByteRange?.(active_key.value, active_body.value, rich_fallback_start.value, rich_fallback_end.value) }, 0);',
  )
  const applyOnceRe = /console_log\(['"]rich-fallback-apply-once: ['"][^\n;]*\);?/
  if (!applyOnceRe.test(s)) {
    throw new Error('[regen-vue] 补件 "PLAN-052 rich-fallback-apply-once" anchor 未命中')
  }
  s = s.replace(
    applyOnceRe,
    (m) => m + '\n;(globalThis as any).__autoJadeRichBridge?.insertAtByteRange?.(fb_key, fb_body, fb_start, fb_end, fb_pending);',
  )
  // ②c-4 补件 5（PLAN-051 T-03）：草稿检查点合并延迟排空调度器（单文档去抖 80ms，
  // 开始排水/强制排空时立刻取消旧定时器，避免快速输入期间连续落盘，同时保证停顿或退出强制排空）。
  const coalesceSchedRe = /console_log\(['"]draft-coalesce-schedule: ['"] \+ ([^)\n]+)\);?/g
  const coalesceMatches = s.match(coalesceSchedRe)?.length ?? 0
  if (coalesceMatches === 0) {
    throw new Error('[regen-vue] 补件 "PLAN-051 draft-coalesce-schedule" anchor 未命中')
  }
  const createRe = /export function createEditorStore\([^)]*\)[^{]*\{/
  if (!createRe.test(s)) {
    throw new Error('[regen-vue] 补件 "PLAN-051 createEditorStore" anchor 未命中')
  }
  s = s.replace(
    createRe,
    (m) => m + '\n  const __draftCoalesceTimers = new Map<string, ReturnType<typeof setTimeout>>();',
  )
  s = s.replace(
    coalesceSchedRe,
    (m, docExpr) =>
      m +
      `\n{ const __did = String(${docExpr}); const __prev = __draftCoalesceTimers.get(__did); if (__prev) clearTimeout(__prev); __draftCoalesceTimers.set(__did, setTimeout(() => { __draftCoalesceTimers.delete(__did); void DraftDrainOf(__did); }, 80)); }`,
  )
  const drainStartRe = /console_log\(['"]draft-drain-start: ['"] \+ ([^)\n]+)\);?/g
  s = s.replace(
    drainStartRe,
    (m, docExpr) =>
      m +
      `\n{ const __did = String(${docExpr}); const __prev = __draftCoalesceTimers.get(__did); if (__prev) { clearTimeout(__prev); __draftCoalesceTimers.delete(__did); } }`,
  )
  fs.writeFileSync(storeTs, s)
  console.log(`[regen-vue] 补件：PLAN-052 富文本桥 + PLAN-051 草稿检查点合并排空调度 ×${coalesceMatches}`)
}

// ②d/②e（补件 3/4）已随上游 PLAN-682 delivered 撤除（2026-09-22 回执步，
// 见头注三批退役：1914 原生直发 :key 绑定 + gen-only 物化扫描落地）。

// ③ engine dist 新鲜度卫兵（并行会话 src 领先 dist 的白屏债务，auto-jade
// e2e-prepare 同款 fail-fast）
if (fs.existsSync(ENGINE_DIST_GUARD)) {
  run(process.execPath, [ENGINE_DIST_GUARD])
} else {
  console.warn(`[regen-vue] WARN: engine dist guard 不存在（${ENGINE_DIST_GUARD}）——跳过`)
}

// ④ install + build（vue-tsc 0 错 + vite build 绿）
run('pnpm', ['install'], { cwd: vueDir, shell: process.platform === 'win32' })
run('pnpm', ['build'], { cwd: vueDir, shell: process.platform === 'win32' })
console.log('[regen-vue] OK: vue 面裸 strict 重建 + build 绿（补件链随 671/646/682 退役，残余垫片族 + splice 两件）')
