/**
 * La comparación de una salida viva con la esperada, para `test/red-portales.ts`.
 *
 * `npm test` compara byte a byte contra `test/esperado/` porque corre sobre grabaciones; `npm run test:red`
 * no puede: el portal publica datos nuevos sin que su estructura cambie. Medido el 2026-12-05: el Consejo de
 * Estado pasó de 870 a 871 páginas de «nulidad electoral» y MinEnergía renombró el PDF de la ficha 40654 al
 * reexportarla. Con la comparación byte a byte esas dos noticias rompían la prueba y el fallo de verdad —un
 * portal que cambia de forma— se perdía entre el ruido.
 *
 * Se compara la forma que arma `formaDe` (`./forma.ts`): la primera línea, las líneas que construye el
 * servidor y los campos de cada resultado. El texto corrido no entra: un PDF reexportado refluye sin que el
 * portal cambie lo que publica. Un documento de texto fijo —una ley de 2004, una sentencia vieja, un error de
 * argumentos— se sigue comparando byte a byte.
 */
import assert from 'node:assert/strict'
import {
  AVISO_DEL_DATO,
  campoDeLinea,
  esSeccion,
  formaDe,
  LECTURAS_DE_FICHA,
  type Forma,
} from './forma.ts'

/** Cómo se compara la salida de un escenario. */
type Clase = 'estable' | 'vivo'

const PORTAL_ROTO = /El portal cambió su estructura|CanarioError/

/**
 * La clase de un escenario por su primera línea: una lectura de un documento de
 * texto fijo se compara byte a byte; lo demás —listados, lotes, fichas— compara
 * la forma. Así un escenario nuevo no hay que clasificarlo a mano; la lista de
 * excepciones es solo para lecturas que no son documentos cerrados.
 */
function clasificar(nombre: string, esperado: string): Clase {
  const primera = (esperado.split('\n').find((l) => l.trim() !== '') ?? '').trim()
  if (primera === 'isError') return 'estable'
  if (!primera.startsWith('Lectura de ')) return 'vivo'
  return LECTURAS_DE_FICHA.has(nombre) ? 'vivo' : 'estable'
}

/**
 * Compara una salida viva con la esperada según la clase del escenario. Lanza un
 * error que dice qué parte de la forma cambió y cuáles son las dos líneas; nunca
 * devuelve vacío.
 */
export function compararSalida(nombre: string, esperado: string, vivo: string): void {
  if (clasificar(nombre, esperado) === 'estable') {
    assert.equal(
      vivo,
      esperado,
      `la salida de ${nombre} cambió: es un documento de texto fijo y no depende de lo que el portal publique hoy`,
    )
    return
  }
  compararForma(nombre, esperado, vivo)
}

function compararForma(nombre: string, esperadoTexto: string, vivoTexto: string): void {
  if (PORTAL_ROTO.test(vivoTexto) && !PORTAL_ROTO.test(esperadoTexto)) {
    throw new Error(
      `la forma de ${nombre} cambió: el portal dejó de entenderse. ` +
        `Lo que trae la salida viva: ${primeraCoincidencia(vivoTexto, PORTAL_ROTO)}`,
    )
  }

  const esperado = formaDe(esperadoTexto)
  const vivo = formaDe(vivoTexto)

  if (esperado.primera !== vivo.primera) {
    throw new Error(`la forma de ${nombre} cambió: la primera línea dice «${esperado.primera}» y llegó «${vivo.primera}»`)
  }

  // Sin una sola línea de estructura ni un resultado no queda forma que comparar: el texto entero es el
  // contrato, y una respuesta distinta es una salida rota, no un dato nuevo del portal.
  if (esperado.lineas.length === 0 && esperado.resultados.length === 0) {
    if (vivoTexto !== esperadoTexto) {
      throw new Error(
        `la forma de ${nombre} cambió: el esperado no trae ni estructura ni resultados, así que su texto entero ` +
          'es el contrato, y la salida viva dice otra cosa',
      )
    }
    return
  }

  comprobarLineas(nombre, esperado, vivo)
  comprobarResultados(nombre, esperado, vivo)
  comprobarFuentes(nombre, esperado, esperadoTexto, vivoTexto)
  if (LECTURAS_DE_FICHA.has(nombre)) comprobarCuerpoDeFicha(nombre, esperadoTexto, vivoTexto)
}

const SIN_CONSULTAR = /^No se pudo consultar: /

/**
 * Una fuente que ahora no responde añade «No se pudo consultar: …», una línea que la forma ignora porque
 * aparece y desaparece con la red. Si el esperado no tenía ninguna, el listado sale incompleto y eso no es
 * un dato nuevo del portal: es el fallo que la prueba no puede tapar.
 */
function comprobarFuentes(nombre: string, esperado: Forma, esperadoTexto: string, vivoTexto: string): void {
  if (!esperado.primera.startsWith('Lista de ')) return
  if (esperadoTexto.split('\n').some((l) => SIN_CONSULTAR.test(l.trim()))) return
  const nueva = vivoTexto
    .split('\n')
    .map((l) => l.trim())
    .find((l) => SIN_CONSULTAR.test(l))
  if (nueva === undefined) return
  throw new Error(
    `la forma de ${nombre} cambió: la salida viva dice «${nueva}» y el esperado no tenía ninguna fuente sin ` +
      'consultar. No es una noticia del portal: una fuente no respondió y el listado sale incompleto.',
  )
}

const PIE = /^Consulta del /
const IMAGEN = /^\[imagen (\S+) \d+ B sha256:[0-9a-f]{64}\]$/

type Cuerpo = { readonly caracteres: number; readonly imagenes: ReadonlyArray<string> }

/** Lo que queda de una lectura cuando se quitan cabecera, campos, secciones, avisos y pie: el documento. */
function cuerpoDe(texto: string): Cuerpo {
  let caracteres = 0
  const imagenes: string[] = []
  let vistas = 0
  for (const linea of texto.replace(/\r\n/g, '\n').split('\n').map((l) => l.trimEnd())) {
    const limpia = linea.trim()
    if (!limpia) continue
    vistas += 1
    if (vistas === 1 || PIE.test(limpia)) continue
    const imagen = IMAGEN.exec(limpia)
    if (imagen) {
      imagenes.push(imagen[1] ?? '')
      continue
    }
    if (AVISO_DEL_DATO.some((p) => p.test(linea)) || esSeccion(linea) || campoDeLinea(linea) !== null) continue
    caracteres += limpia.length
  }
  return { caracteres, imagenes }
}

/**
 * La lectura de una ficha es la única salida viva cuyo cuerpo es el documento entero: si el articulado
 * desaparece o se queda en basura, las cabeceras y el pie siguen igual y la forma no lo veía. Las imágenes
 * de un escaneo también son el documento: si dejan de llegar, la lectura ya no es la misma.
 */
function comprobarCuerpoDeFicha(nombre: string, esperadoTexto: string, vivoTexto: string): void {
  const antes = cuerpoDe(esperadoTexto)
  const ahora = cuerpoDe(vivoTexto)
  if (ahora.caracteres * 2 < antes.caracteres) {
    throw new Error(
      `la forma de ${nombre} cambió: el cuerpo trae ${ahora.caracteres} caracteres y el esperado ${antes.caracteres}. ` +
        'Perder el texto del documento no es un dato nuevo: el lector dejó de encontrar el articulado.',
    )
  }
  if (ahora.imagenes.join('|') !== antes.imagenes.join('|')) {
    throw new Error(
      `la forma de ${nombre} cambió: las imágenes del documento son (${ahora.imagenes.join(', ') || 'ninguna'}) y el ` +
        `esperado trae (${antes.imagenes.join(', ') || 'ninguna'}). Un escaneo que deja de entregar sus páginas no es ` +
        'un dato nuevo.',
    )
  }
}

// Búsqueda codiciosa: el primer sitio donde aparece cada línea esperada después
// de la anterior. Una línea de más en la salida viva no rompe la prueba (es un
// aviso nuevo del portal, un dato); que falte una, sí. Coste O(esperado × vivo).
function comprobarLineas(nombre: string, esperado: Forma, vivo: Forma): void {
  let desde = 0
  for (const [i, linea] of esperado.lineas.entries()) {
    const hallada = vivo.lineas.indexOf(linea, desde)
    if (hallada !== -1) {
      desde = hallada + 1
      continue
    }
    const enSuSitio = vivo.lineas[desde]
    const donde = enSuSitio === undefined ? 'la salida viva termina antes' : `en su lugar llegó «${enSuSitio}»`
    throw new Error(
      `la forma de ${nombre} cambió: falta la línea ${i + 1} de la estructura («${linea}») y ${donde}`,
    )
  }
}

function conserva(vivos: ReadonlyArray<string>, esperados: ReadonlyArray<string>): boolean {
  const copia = [...vivos]
  for (const campo of esperados) {
    const sitio = copia.indexOf(campo)
    if (sitio === -1) return false
    copia.splice(sitio, 1)
  }
  return true
}

const falta = (vivos: ReadonlyArray<string>, esperados: ReadonlyArray<string>): string[] => {
  const copia = [...vivos]
  return esperados.filter((campo) => {
    const sitio = copia.indexOf(campo)
    if (sitio === -1) return true
    copia.splice(sitio, 1)
    return false
  })
}

function comprobarResultados(nombre: string, esperado: Forma, vivo: Forma): void {
  if (esperado.resultados.length === 0) return
  if (vivo.resultados.length === 0) {
    throw new Error(
      `la forma de ${nombre} cambió: el esperado trae ${esperado.resultados.length} resultado(s) y la salida viva ` +
        `ninguno. Un listado vacío donde el portal siempre devuelve resultados no se lee como «no existe», se lee ` +
        `como «el lector se rompió»: es el peor fallo de esta herramienta.`,
    )
  }

  const usados = new Set<number>()
  for (const [i, campos] of esperado.resultados.entries()) {
    const hallado = vivo.resultados.findIndex((suyos, j) => !usados.has(j) && conserva(suyos, campos))
    if (hallado !== -1) {
      usados.add(hallado)
      continue
    }
    const parecido = masParecido(vivo.resultados, campos)
    const faltan = falta(parecido, campos)
    const conEsos = vivo.resultados.filter((suyos) => conserva(suyos, campos)).length
    const esperados = esperado.resultados.filter((suyos) => suyos.join('|') === campos.join('|')).length
    const detalle = faltan.length
      ? ` El más parecido trae (${parecido.join(' · ')}) y le falta(n): ${faltan.join(', ')}`
      : ` La salida viva trae ${conEsos} resultado(s) con esos campos y el esperado tiene ${esperados}`
    throw new Error(
      `la forma de ${nombre} cambió: el resultado ${i + 1} del esperado trae (${campos.join(' · ')}).${detalle}`,
    )
  }
  comprobarDuplicados(nombre, esperado, vivo, usados)
}

/**
 * N copias del mismo resultado no son una lista: el lector repitió un elemento. Solo se exige diversidad
 * cuando el esperado la tiene, que es el caso de cualquier listado real.
 */
function comprobarDuplicados(
  nombre: string,
  esperado: Forma,
  vivo: Forma,
  usados: ReadonlySet<number>,
): void {
  if (esperado.titulos.length < 2 || new Set(esperado.titulos).size !== esperado.titulos.length) return
  const suyos = [...usados]
    .sort((a, b) => a - b)
    .map((i) => vivo.titulos[i] ?? '')
  if (suyos.length < 2 || new Set(suyos).size > 1) return
  throw new Error(
    `la forma de ${nombre} cambió: los ${suyos.length} resultados llevan el mismo título («${suyos[0] ?? ''}») y el ` +
      'esperado trae títulos distintos. Un elemento repetido es el lector roto, no una lista.',
  )
}

function masParecido(candidatos: ReadonlyArray<ReadonlyArray<string>>, campos: ReadonlyArray<string>): ReadonlyArray<string> {
  let mejor: ReadonlyArray<string> = candidatos[0] ?? []
  let masCampos = 0
  for (const suyos of candidatos) {
    const comunes = campos.filter((c) => suyos.includes(c)).length
    if (comunes > masCampos) {
      masCampos = comunes
      mejor = suyos
    }
  }
  return mejor
}

function primeraCoincidencia(texto: string, patron: RegExp): string {
  return texto.split('\n').find((l) => patron.test(l)) ?? texto.slice(0, 200)
}
