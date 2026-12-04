/**
 * Regraba `test/grabaciones/` contra los portales vivos corriendo los escenarios
 * de `test/escenarios.ts` sobre el bundle. Gasta una pasada de peticiones reales:
 * córrelo solo cuando un portal cambió de verdad.
 *
 * `SOLO=nombre1,nombre2` graba únicamente esos escenarios y no borra las demás
 * grabaciones: para cubrir un escenario nuevo sin repetir la pasada completa.
 */
import { rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Cliente } from '../test/cliente.ts'
import { ESCENARIOS } from '../test/escenarios.ts'

const solo = (process.env['SOLO'] ?? '').split(',').map((n) => n.trim()).filter(Boolean)
const escenarios = solo.length ? ESCENARIOS.filter((e) => solo.includes(e.nombre)) : ESCENARIOS
if (!escenarios.length) {
  throw new Error(`SOLO="${process.env['SOLO']}" no coincide con ningún escenario. Nombres: ${ESCENARIOS.map((e) => e.nombre).join(', ')}`)
}

const dir = fileURLToPath(new URL('../test/grabaciones/', import.meta.url))
if (!solo.length) rmSync(dir, { recursive: true, force: true })
const cliente = new Cliente({ MODO_RED: 'grabar', GRABACIONES: dir, CACHE_DIR: 'off' })
try {
  await cliente.iniciar()
  for (const e of escenarios) {
    const t0 = performance.now()
    const texto = await cliente.herramienta(e.herramienta, e.argumentos)
    process.stdout.write(`${e.nombre}: ${Math.round(performance.now() - t0)} ms, ${texto.length} caracteres${texto.startsWith('isError') ? ' (ERROR)' : ''}\n`)
  }
} finally {
  cliente.cerrar()
}
