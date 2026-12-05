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
 * Los casos de `formaDe` también: son la prueba sin red de cómo compara
 * `test/red-portales.ts` la salida viva (ver `test/comparacion.ts`), con pares construidos desde `esperado/`.
 *
 * Regrabar tras un cambio deliberado del portal: `npm run grabar`.
 * Aceptar un cambio deliberado de la salida: `ACTUALIZAR=1 npm test`.
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { tipoCompatible } from '../src/nucleo/norma/identidad.ts'
import { avisoPaginasSinTexto } from '../src/nucleo/pdf/ilegibles.ts'
import './pdf-bordes.ts'
import { Cliente, sinFecha } from './cliente.ts'
import { ESCENARIOS } from './escenarios.ts'
import { compararSalida } from './comparacion.ts'
import { formaDe } from './forma.ts'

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

const sinResultados = (texto: string): string => texto.split('\n').filter((l) => !/^- |^ {2}/.test(l)).join('\n')

const conUnResultadoNuevo = (texto: string): string =>
  texto.replace(
    '\n- Decreto',
    '\n- Ley 9999 de 2099\n  Norma recién publicada\n  ref: gestor:1\n  https://x/1\n- Decreto',
  )

const conResultadoDondeNoHabia = (texto: string): string =>
  texto
    .replace('Consultadas sin resultado: Gestor Normativo de Función Pública, Agencia Nacional de Seguridad Vial\n', '')
    .replace(
      '\n\nEsto no prueba',
      '\n\n- Resolución 912 de 2026\n  Encontrada\n  ref: sectorial:ansv:https://x/912.pdf\n  https://x/912.pdf\n\nEsto no prueba',
    )

const conElTotalSubido = (texto: string): string => texto.replace('de 870', 'de 871')
const conElPdfRenombrado = (texto: string): string => texto.replace('_22852.pdf', '_87645.pdf')
const conOtraPrimeraLinea = (texto: string): string => texto.replace('Lista de normas.', 'Lista de decretos.')
const conUnRefMenos = (texto: string): string => texto.replace('  ref: gestor:62866\n', '')
const conUnaPalabraCambiada = (texto: string): string => texto.replace('Clasificación', 'Clasificacion')
const conElPortalRoto = (): string =>
  'Lista de normas.\nEl portal cambió su estructura y esta extensión no pudo leer la respuesta (prueba).'

// N-05.A: una respuesta sin estructura ni resultados no tiene forma que comparar; su texto es el contrato.
const comoBasuraDondeNoHabiaNada = (): string => 'Lista de normas.\nError: fallo interno total'

// N-05.B: se conservan las líneas de estructura (campos, secciones, pie e imágenes) y se destruye el cuerpo.
// `esDeEstructura` usa la propia comparación: una línea que `formaDe` extrae es estructura.
const esDeEstructura = (linea: string): boolean => formaDe(`Lectura de una norma.\n${linea}`).lineas.length > 0

const conElCuerpoDestruido = (texto: string): string => {
  let primera = true
  return texto
    .split('\n')
    .map((linea) => {
      const limpia = linea.trim()
      if (!limpia) return linea
      if (primera) {
        primera = false
        return linea
      }
      if (limpia.startsWith('Consulta del ') || limpia.startsWith('[imagen ') || esDeEstructura(linea)) return linea
      return '«BASURA»'
    })
    .join('\n')
}

// N-05.C: una fuente que deja de responder añade un aviso que la forma ignora.
const conUnaFuenteCaida = (texto: string): string =>
  texto.replace(/\n\n/, '\nNo se pudo consultar: gestor (HTTP 500)\n\n')

// N-05.C: los resultados llegan degenerados (`undefined`, una `ref` inventada, una URL sin host).
const conResultadosDegenerados = (texto: string): string => {
  const forma = formaDe(texto)
  const item = ['- undefined', '  basura', '  Estado: undefined', '  ref: roto:0', '  http://'].join('\n')
  const corte = texto.indexOf('\n- ')
  const cola = texto.indexOf('\nPara leer una:')
  const items = Array.from({ length: forma.resultados.length }, () => item).join('\n')
  return `${texto.slice(0, corte)}\n${items}${texto.slice(cola)}`
}

// N-05.C: el lector repite el mismo elemento N veces con los campos de siempre: la forma no lo distingue.
const conResultadosRepetidos = (texto: string): string => {
  let primero = ''
  return texto
    .split('\n')
    .map((linea) => {
      if (!linea.startsWith('- ')) return linea
      primero ||= linea
      return primero
    })
    .join('\n')
}

// `rompe` es el fragmento del mensaje que delata la causa: cada caso debe fallar
// por lo suyo, no porque la prueba se rompa por otro lado.
const CASOS_DE_FORMA: ReadonlyArray<{
  readonly escenario: string
  readonly cambio: string
  readonly vivo: (esperado: string) => string
  readonly rompe: RegExp | null
}> = [
  { escenario: 'consejo-texto', cambio: 'el total de páginas sube de 870 a 871', vivo: conElTotalSubido, rompe: null },
  { escenario: 'minenergia-leer-40654', cambio: 'el portal reexporta la ficha y renombra el PDF', vivo: conElPdfRenombrado, rompe: null },
  { escenario: 'teletrabajo', cambio: 'el portal publica un resultado nuevo', vivo: conUnResultadoNuevo, rompe: null },
  { escenario: 'ansv-resolucion-912', cambio: 'aparece la norma que el portal no tenía', vivo: conResultadoDondeNoHabia, rompe: null },
  { escenario: 'creg-resoluciones-2021', cambio: 'el listado llega sin resultados', vivo: sinResultados, rompe: /ninguno/ },
  { escenario: 'teletrabajo', cambio: 'cambia la primera línea', vivo: conOtraPrimeraLinea, rompe: /primera línea/ },
  { escenario: 'teletrabajo', cambio: 'un resultado pierde su ref', vivo: conUnRefMenos, rompe: /resultado 3 del esperado/ },
  { escenario: 'teletrabajo', cambio: 'el portal deja de entenderse', vivo: conElPortalRoto, rompe: /dejó de entenderse/ },
  { escenario: 'ley-909-art-5', cambio: 'una palabra de un documento de texto fijo', vivo: conUnaPalabraCambiada, rompe: /texto fijo/ },
  { escenario: 'tema-sin-resultados', cambio: 'la respuesta sin estructura ni resultados llega como basura', vivo: comoBasuraDondeNoHabiaNada, rompe: /texto entero/ },
  { escenario: 'minenergia-leer-40654', cambio: 'el cuerpo de la lectura se destruye y quedan las cabeceras', vivo: conElCuerpoDestruido, rompe: /el cuerpo trae/ },
  { escenario: 'creg-resoluciones-2021', cambio: 'una fuente deja de responder y el listado sale incompleto', vivo: conUnaFuenteCaida, rompe: /una fuente no respondió/ },
  { escenario: 'creg-resoluciones-2021', cambio: 'los resultados llegan degenerados y repetidos', vivo: conResultadosDegenerados, rompe: /resultado 1 del esperado/ },
  { escenario: 'creg-resoluciones-2021', cambio: 'el lector repite el mismo elemento N veces', vivo: conResultadosRepetidos, rompe: /mismo título/ },
]

test('la forma de la salida viva separa un dato nuevo de una forma rota', () => {
  for (const caso of CASOS_DE_FORMA) {
    const esperado = readFileSync(new URL(`${caso.escenario}.txt`, ESPERADO), 'utf8')
    const vivo = caso.vivo(esperado)
    if (caso.rompe === null) {
      assert.doesNotThrow(() => compararSalida(caso.escenario, esperado, vivo), `${caso.cambio} no debería romper la prueba`)
      continue
    }
    assert.throws(() => compararSalida(caso.escenario, esperado, vivo), caso.rompe, `${caso.cambio} debería romperla`)
  }
})

// Una salida esperada no puede estar en desacuerdo consigo misma: si lo estuviera,
// la capa de portales vivos estaría roja por la forma y no por el portal.
test('cada esperado se compara igual consigo mismo', () => {
  for (const fichero of readdirSync(ESPERADO)) {
    if (!fichero.endsWith('.txt') || fichero === 'tools-list.txt') continue
    const nombre = fichero.replace(/\.txt$/, '')
    const esperado = readFileSync(new URL(fichero, ESPERADO), 'utf8')
    assert.doesNotThrow(() => compararSalida(nombre, esperado, esperado), nombre)
  }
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
