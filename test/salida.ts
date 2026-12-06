/**
 * Cada escenario corre sobre las respuestas grabadas en `test/grabaciones/` y su salida se
 * compara byte a byte con `test/esperado/`. Regrabar: `npm run grabar`. Aceptar un cambio
 * deliberado: `ACTUALIZAR=1 npm test`.
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { Cliente, sinFecha } from './cliente.ts'
import { ESCENARIOS } from './escenarios.ts'

const ESPERADO = new URL('./esperado/', import.meta.url)
const actualizar = process.env['ACTUALIZAR'] === '1'
const cliente = new Cliente({
  MODO_RED: 'reproducir',
  GRABACIONES: fileURLToPath(new URL('./grabaciones/', import.meta.url)),
  CACHE_DIR: 'off',
})

before(() => cliente.iniciar())
after(() => cliente.cerrar())

test('tools/list no cambia', async () => {
  const r = await cliente.peticion('tools/list', {})
  comparar('tools-list', `${JSON.stringify(r.result, null, 2)}\n`)
})

for (const e of ESCENARIOS) {
  test(`${e.herramienta} · ${e.nombre}`, async () => {
    comparar(e.nombre, sinFecha(await cliente.herramienta(e.herramienta, e.argumentos)))
  })
}

function comparar(nombre: string, obtenido: string): void {
  const fichero = new URL(`${nombre}.txt`, ESPERADO)
  if (actualizar || !existsSync(fichero)) {
    mkdirSync(ESPERADO, { recursive: true })
    writeFileSync(fichero, obtenido)
    if (!actualizar) assert.fail(`no había salida esperada para ${nombre}: se escribió; revísala y vuelve a correr`)
    return
  }
  assert.equal(obtenido, readFileSync(fichero, 'utf8'), `la salida de ${nombre} cambió`)
}
