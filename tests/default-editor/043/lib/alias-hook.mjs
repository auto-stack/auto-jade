// tests/default-editor/043/lib/alias-hook.mjs — resolve the `@/` alias of the
// GENERATED Vue project (gen/front/vue) so its real store and API client load
// under Node with TypeScript type stripping. Nothing of the project is copied
// or re-implemented: the store under test is the file the Vue build consumes.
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
    throw new Error(`[043] alias target missing in the generated project: ${specifier}`)
  }
  return next(specifier, context)
}
