/**
 * Cada escenario contra los portales vivos, sin caché, comparado con `test/esperado/`. Un fallo dice
 * que un portal cambió de forma (línea o campo) o que el lector dejó de entenderlo. SIN_RED=1 la omite.
 * Si el cambio es del portal y se acepta: `ACTUALIZAR=1 npm run test:red` reescribe lo esperado.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { Cliente, sinFecha } from './cliente.ts'
import { ESCENARIOS } from './escenarios.ts'
import { compararSalida } from './comparacion.ts'

const omitir = process.env['SIN_RED'] ? 'SIN_RED=1' : false
const actualizar = process.env['ACTUALIZAR'] === '1'
const cliente = new Cliente({ CACHE_DIR: 'off' })

before(() => (omitir ? undefined : cliente.iniciar()))
after(() => cliente.cerrar())

for (const e of ESCENARIOS) {
  test(`RED: ${e.nombre}`, { skip: omitir, timeout: 180_000 }, async () => {
    const fichero = new URL(`./esperado/${e.nombre}.txt`, import.meta.url)
    const vivo = sinFecha(await cliente.herramienta(e.herramienta, e.argumentos))
    if (actualizar) {
      writeFileSync(fichero, vivo)
      return
    }
    compararSalida(e.nombre, readFileSync(fichero, 'utf8'), vivo)
  })
}
