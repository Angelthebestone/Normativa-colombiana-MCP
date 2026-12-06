/**
 * Los mismos escenarios de `salida.ts` contra los portales vivos, sin caché. Un fallo dice que un
 * portal cambió de forma (línea o campo) o que el lector dejó de entenderlo. SIN_RED=1 la omite.
 * Si cambió el portal: `npm run grabar` y `ACTUALIZAR=1 npm test`.
 */
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { Cliente, sinFecha } from './cliente.ts'
import { ESCENARIOS } from './escenarios.ts'
import { compararSalida } from './comparacion.ts'

const omitir = process.env['SIN_RED'] ? 'SIN_RED=1' : false
const cliente = new Cliente({ CACHE_DIR: 'off' })

before(() => (omitir ? undefined : cliente.iniciar()))
after(() => cliente.cerrar())

for (const e of ESCENARIOS) {
  test(`RED: ${e.nombre}`, { skip: omitir || (e.soloGrabacion ? 'portal averiado: solo con grabación' : false), timeout: 180_000 }, async () => {
    const esperado = readFileSync(new URL(`./esperado/${e.nombre}.txt`, import.meta.url), 'utf8')
    compararSalida(e.nombre, esperado, sinFecha(await cliente.herramienta(e.herramienta, e.argumentos)))
  })
}
