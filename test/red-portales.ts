/**
 * RED: los portales siguen sirviendo lo que se grabó. Corre los mismos escenarios
 * que `salida.ts` contra los portales vivos, sin caché, y compara con la salida
 * esperada. Un fallo aquí dice que una página del Estado cambió (o publicó algo
 * nuevo): mira el diff, y si el cambio es del portal, `npm run grabar` y
 * `ACTUALIZAR=1 npm test`. SIN_RED=1 la omite.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { Cliente, sinFecha } from './cliente.ts'
import { ESCENARIOS } from './escenarios.ts'

const omitir = process.env['SIN_RED'] ? 'SIN_RED=1' : false
const cliente = new Cliente({ CACHE_DIR: 'off' })

before(() => (omitir ? undefined : cliente.iniciar()))
after(() => cliente.cerrar())

for (const e of ESCENARIOS) {
  test(`RED: ${e.nombre}`, { skip: omitir, timeout: 180_000 }, async () => {
    const esperado = readFileSync(new URL(`./esperado/${e.nombre}.txt`, import.meta.url), 'utf8')
    assert.equal(sinFecha(await cliente.herramienta(e.herramienta, e.argumentos)), esperado, `el portal de ${e.nombre} cambió`)
  })
}
