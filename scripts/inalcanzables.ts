/**
 * Lista los ficheros de `src/` que el bundle no alcanza desde `src/index.ts`.
 * Un fichero inalcanzable es código muerto: ningún cliente MCP puede ejecutarlo.
 * Sale con código 1 si hay alguno, para que la puerta lo detecte.
 */

import { join } from 'node:path'
import { build, transform } from 'esbuild'
import { readdirSync, readFileSync } from 'node:fs'

const r = await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  metafile: true,
  packages: 'external',
  logLevel: 'silent',
})
const alcanzados = new Set(Object.keys(r.metafile.inputs).map((f) => f.replace(/\\/g, '/')))
const todos = (readdirSync('src', { recursive: true }) as string[])
  .map((f) => join('src', f).replace(/\\/g, '/'))
  .filter((f) => f.endsWith('.ts'))
// Un fichero solo de tipos desaparece al compilar y nunca figura en el bundle:
// se distingue porque su transformación a JS queda vacía.
const soloTipos = async (f: string): Promise<boolean> =>
  (await transform(readFileSync(f, 'utf8'), { loader: 'ts' })).code.replace(/export\s*\{\s*\};?/g, '').trim() === ''
const candidatos = todos.filter((f) => !alcanzados.has(f))
const muertos = (await Promise.all(candidatos.map(async (f) => ((await soloTipos(f)) ? null : f))))
  .filter((f): f is string => f !== null)
  .sort()
for (const f of muertos) process.stdout.write(`${f}\n`)
process.exitCode = muertos.length ? 1 : 0
