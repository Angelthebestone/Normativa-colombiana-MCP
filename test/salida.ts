/**
 * La salida cruda de cada herramienta no cambia. El servidor corre sobre las
 * respuestas de los portales grabadas en `test/grabaciones/` (MODO_RED=reproducir:
 * ninguna petición sale a la red) y cada respuesta se compara byte a byte con
 * `test/esperado/<escenario>.txt`.
 *
 * La tabla de `tipoCompatible` va aquí y no en un escenario porque no hay portal
 * que la muestre: son las formas del plural que rotulan los portales. El aviso de
 * las páginas de un PDF que quedaron sin leer, por lo mismo: ninguna grabación de
 * PDF trae páginas ilegibles (medido el 2026-12-04), así que no hay escenario que
 * lo muestre.
 *
 * Regrabar tras un cambio deliberado del portal: `npm run grabar`.
 * Aceptar un cambio deliberado de la salida: `ACTUALIZAR=1 npm test`.
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { tipoCompatible } from '../src/nucleo/norma/identidad.ts'
import { avisoPaginasSinTexto } from '../src/nucleo/pdf/ilegibles.ts'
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

// Los portales rotulan en plural; una tabla cubre las formas que la consulta debe entender.
const TIPOS: ReadonlyArray<readonly [string, string, boolean]> = [
  ['ley', 'Leyes', true],
  ['resolución', 'Resoluciones', true],
  ['circular', 'Circulares Externas', true],
  ['orden', 'Órdenes', true],
  ['manual', 'Manuales', true],
  ['informe', 'Informes', true],
  ['decreto', 'Decretos', true],
  ['acto', 'Actos', true],
  ['acuerdo', 'Acuerdos', true],
  ['decreto', 'Decreto Ley', true],
  ['ley', 'Decretos', false],
  ['circular', 'Resoluciones', false],
]

test('tipoCompatible entiende los plurales de los portales', () => {
  for (const [pedido, hallado, esperado] of TIPOS) {
    assert.equal(tipoCompatible(pedido, hallado), esperado, `${pedido} contra ${hallado}`)
  }
})

// El texto que lee el agente cuando el PDF no pudo leer todas sus páginas: cuáles son
// (con el tope de la línea) y el enlace de la primera, que es como se ven.
test('el aviso de un PDF con páginas sin leer dice cuáles y dónde verlas', () => {
  const enlace = (pagina: number) => `https://portal.gov.co/norma.pdf#page=${pagina}`
  const cola = 'Sus fuentes no traen el mapa de caracteres y ese texto no se inventa: ábrelas en'
  assert.equal(avisoPaginasSinTexto({ paginas: [], total: 67 }, enlace), '', 'sin páginas no hay aviso')
  assert.equal(
    avisoPaginasSinTexto({ paginas: [3], total: 67 }, enlace),
    `Páginas con texto sin leer: 1 de 67 (3). ${cola} https://portal.gov.co/norma.pdf#page=3.`,
  )
  assert.equal(
    avisoPaginasSinTexto({ paginas: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], total: 67 }, enlace),
    `Páginas con texto sin leer: 13 de 67 (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 y 1 más). ${cola} https://portal.gov.co/norma.pdf#page=1.`,
  )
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
