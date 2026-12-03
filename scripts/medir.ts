/**
 * Frío contra caliente sobre los escenarios de `test/escenarios.ts`, contra los
 * portales vivos y el bundle real. Por escenario: la llamada en un proceso con la
 * caché de disco vacía y propia del escenario (frío), la misma en un proceso NUEVO sobre esa caché
 * (disco) y repetida en ese proceso (memoria). Gasta una pasada de peticiones reales.
 *
 *   npm run build && node scripts/medir.ts [filtro]
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Cliente } from '../test/cliente.ts'
import { ESCENARIOS, type Escenario } from '../test/escenarios.ts'

const filtro = process.argv[2] ?? ''

async function cronometrar(c: Cliente, e: Escenario): Promise<number> {
  const t0 = performance.now()
  await c.herramienta(e.herramienta, e.argumentos)
  return performance.now() - t0
}

async function enProcesoNuevo<T>(dir: string, hacer: (c: Cliente) => Promise<T>): Promise<T> {
  const c = new Cliente({ CACHE_DIR: dir })
  try {
    await c.iniciar()
    return await hacer(c)
  } finally {
    c.cerrar()
  }
}

process.stdout.write('escenario                     frío ms   disco ms  memoria ms  frío/disco  frío/memoria\n')
for (const e of ESCENARIOS.filter((x) => x.nombre.includes(filtro))) {
  const dir = mkdtempSync(join(tmpdir(), 'normativa-medir-'))
  try {
    const frio = await enProcesoNuevo(dir, (c) => cronometrar(c, e))
    const [disco, memoria] = await enProcesoNuevo(dir, async (c) => [await cronometrar(c, e), await cronometrar(c, e)] as const)
    const fila = [e.nombre.padEnd(28), frio.toFixed(0).padStart(8), disco.toFixed(0).padStart(10), memoria.toFixed(1).padStart(11)]
    process.stdout.write(`${fila.join('')}${`${(frio / disco).toFixed(0)}x`.padStart(12)}${`${(frio / memoria).toFixed(0)}x`.padStart(14)}\n`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
