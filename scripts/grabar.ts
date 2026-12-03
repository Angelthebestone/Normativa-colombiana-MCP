/**
 * Regraba `test/grabaciones/` contra los portales vivos corriendo los escenarios
 * de `test/escenarios.ts` sobre el bundle. Gasta una pasada de peticiones reales:
 * córrelo solo cuando un portal cambió de verdad.
 */
import { rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Cliente } from '../test/cliente.ts'
import { ESCENARIOS } from '../test/escenarios.ts'

const dir = fileURLToPath(new URL('../test/grabaciones/', import.meta.url))
rmSync(dir, { recursive: true, force: true })
const cliente = new Cliente({ MODO_RED: 'grabar', GRABACIONES: dir, CACHE_DIR: 'off' })
try {
  await cliente.iniciar()
  for (const e of ESCENARIOS) {
    const t0 = performance.now()
    const texto = await cliente.herramienta(e.herramienta, e.argumentos)
    process.stdout.write(`${e.nombre}: ${Math.round(performance.now() - t0)} ms, ${texto.length} caracteres${texto.startsWith('isError') ? ' (ERROR)' : ''}\n`)
  }
} finally {
  cliente.cerrar()
}
