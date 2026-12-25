// tests/default-editor/051/lib/alias-hook.mjs — resolve `@/` for gen/front/vue.
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'gen', 'front', 'vue', 'src')

export async function resolve(specifier, context, next) {
  if (specifier.startsWith('@/')) {
    const rel = specifier.slice(2)
    for (const cand of [rel + '.ts', path.join(rel, 'index.ts')]) {
      const url = pathToFileURL(path.join(SRC, cand)).href
      if ((await import('node:fs')).existsSync(fileURLToPath(url))) return { url, shortCircuit: true }
    }
    throw new Error(`[051] alias target missing in the generated project: ${specifier}`)
  }
  return next(specifier, context)
}
