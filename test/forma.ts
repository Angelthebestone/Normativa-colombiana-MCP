/**
 * La forma de una salida, para la capa de portales vivos.
 *
 * `npm test` compara byte a byte contra `test/esperado/` porque corre sobre
 * grabaciones; `npm run test:red` no puede: el portal publica datos nuevos sin
 * que su estructura cambie. Medido el 2026-12-05: el Consejo de Estado pasó de
 * 870 a 871 páginas de «nulidad electoral» y MinEnergía renombró el PDF de la
 * ficha 40654 al reexportarla. Con la comparación byte a byte esas dos noticias
 * rompían la prueba y el fallo de verdad —un portal que cambia de forma— se
 * perdía entre el ruido.
 *
 * Se compara la forma: la primera línea, las líneas que construye el servidor
 * (con números, fechas y URLs normalizados) y los campos de cada resultado. El
 * texto corrido no entra: un PDF reexportado refluye sin que el portal cambie lo
 * que publica. Un documento de texto fijo —una ley de 2004, una sentencia
 * vieja, un error de argumentos— se sigue comparando byte a byte.
 *
 * Ejemplo (el esperado real está en `test/esperado/teletrabajo.txt`):
 *
 * ```ts
 * formaDe('Lista de normas.\nFuente: Gestor\n\n- Ley 909 de 2004\n  ref: gestor:14861\n  https://x/1')
 * // { primera: 'Lista de normas.',
 * //   lineas: ['Fuente: <texto>'],
 * //   resultados: [['-', '  ref: <ref>', '  <url>']],
 * //   titulos: ['- Ley 909 de 2004'] }
 * ```
 */
import assert from 'node:assert/strict'

/** Cómo se compara la salida de un escenario. */
type Clase = 'estable' | 'vivo'

export type Forma = {
  /** La primera línea, literal: dice qué clase de respuesta es. */
  readonly primera: string
  /** Las líneas que construye el servidor, en orden y con los datos normalizados. */
  readonly lineas: ReadonlyArray<string>
  /** Por resultado: los campos que trae, en orden. */
  readonly resultados: ReadonlyArray<ReadonlyArray<string>>
  /** La línea de entrada de cada resultado, literal: distingue una lista de N copias del mismo elemento. */
  readonly titulos: ReadonlyArray<string>
}

const MESES = 'enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre'

// El orden importa: una URL trae fechas y números dentro y una fecha trae números.
const NORMALIZACIONES: ReadonlyArray<readonly [RegExp, string]> = [
  [/https?:\/\/\S+/g, '<url>'],
  [/\b\d{4}-\d{2}-\d{2}\b/g, '<fecha>'],
  [/\b\d{1,2}\/\d{1,2}\/\d{4}\b/g, '<fecha>'],
  [new RegExp(`\\b\\d{1,2} de (?:${MESES}) de \\d{4}\\b`, 'gi'), '<fecha>'],
  [/\b\d+(?:[.,]\d+)*\b/g, '<n>'],
]

/** Números, fechas y URLs a marcadores: es lo que el portal cambia al publicar. */
function normalizarDatos(texto: string): string {
  return NORMALIZACIONES.reduce((t, [patron, marca]) => t.replace(patron, marca), texto)
}

// Un campo es una etiqueta de hasta 59 caracteres seguida de dos puntos y
// espacio: «Fuente: X». Más que eso es una frase con dos puntos, no un campo.
const CAMPO = /^( {0,6})(\p{L}[^:\n]{0,58}):\s/u

const ENTRADA = /^(?:- |\d+\. )/

const SANGRIA = /^ */

// Líneas que arma el servidor a partir de lo que entendió del portal: si
// desaparecen, el lector dejó de encontrar una parte del documento.
const SECCIONES: ReadonlyArray<RegExp> = [
  /^--- .+ ---$/, // «--- antecedentes ---»
  /^\S.*\(\d+ de \d+ bloques\)$/, // «Artículo 1 a Artículo 6 (6 de 6 bloques)»
  /^\p{Lu}[\p{L} ]*\(\d+ de \d+\)$/u, // «Normas (5 de 9)», «Conceptos (0 de 44)»
]

// Aparecen o desaparecen cuando el portal publica o deja de publicar algo, no
// cuando cambia de forma: un listado que hoy dice «Consultadas sin resultado»
// porque la norma no está deja de decirlo el día que la publican. Cada patrón
// está copiado de una salida real de `test/esperado/`.
const AVISO_DEL_DATO: ReadonlyArray<RegExp> = [
  /^Consultadas sin resultado: /, // mintic-resolucion-227.txt
  /^No se pudo consultar: /, // ansv-resolucion-912.txt: la fuente no respondió, es la red
  /^(?:No hay|Hay) más\b/, // anla-tema-licencia.txt: el portal publicó la página siguiente
  /^Esto no prueba que /, // tema-sin-resultados.txt: aparece mientras no haya resultados
  /^Y un vacío aquí NO prueba /, // diario-oficial-ley-909.txt
]

const PORTAL_ROTO = /El portal cambió su estructura|CanarioError/

// Un valor crudo de JavaScript en la salida delata un campo que se perdió: no es un dato del portal y se
// compara tal cual, para que una salida con «undefined» no pase por un texto cualquiera.
const CRUDO = /^(?:undefined|null|NaN|\[object \S+\])$/

const esUrl = (texto: string): boolean => {
  try {
    const url = new URL(texto)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== ''
  } catch {
    return false
  }
}

/**
 * El valor de un campo es un dato: se conserva la etiqueta y el tipo de valor,
 * no el valor. «Estado: Vigente» pasa a «Estado: <texto>»; el día que el portal
 * publica «Derogado» eso es una noticia, no un cambio de forma.
 */
function valorDe(valor: string): string {
  if (esUrl(valor)) return '<url>'
  const crudo = valor.trim()
  if (CRUDO.test(crudo)) return crudo
  if (/^[a-z][a-z0-9_-]*:\S/.test(valor)) return '<ref>'
  const normal = normalizarDatos(valor)
  if (normal === '<fecha>') return '<fecha>'
  if (normal === '<n>') return '<n>'
  return '<texto>'
}

// Conserva la sangría: distingue un campo del resultado de un campo anidado.
function campoDeLinea(linea: string): string | null {
  const m = CAMPO.exec(linea)
  if (m === null) return null
  const [todo, sangria, etiqueta] = m
  if (sangria === undefined || etiqueta === undefined) return null
  return `${sangria}${normalizarDatos(etiqueta)}: ${valorDe(linea.slice(todo.length))}`
}

// Una línea de un resultado sin etiqueta es su descripción o su enlace.
function lineaDeResultado(linea: string): string {
  const campo = campoDeLinea(linea)
  if (campo !== null) return campo
  const sangria = SANGRIA.exec(linea)?.[0] ?? ''
  const valor = linea.trim()
  const marca = esUrl(valor) ? '<url>' : CRUDO.test(valor) ? valor : '<texto>'
  return `${sangria}${marca}`
}

// El título de un resultado es un dato y no se compara, pero un «- undefined» no es un título: se deja
// escrito para que la comparación lo vea y no lo lea como el marcador de siempre.
function marcaDeEntrada(linea: string): string {
  const marca = linea.startsWith('- ') ? '-' : '<n>.'
  const titulo = linea.replace(ENTRADA, '').trim()
  return CRUDO.test(titulo) ? `${marca} ${titulo}` : marca
}

const agregar = (destino: string[], linea: string): void => {
  const ultima = destino.at(-1)
  if (ultima?.trim() === '<texto>' && linea.trim() === '<texto>') return
  destino.push(linea)
}

const esSeccion = (linea: string): boolean => SECCIONES.some((p) => p.test(linea))

/** La forma de una salida tal como la compara `compararSalida`. */
export function formaDe(texto: string): Forma {
  const lineas = texto.replace(/\r\n/g, '\n').split('\n').map((l) => l.trimEnd())
  const primera = lineas.find((l) => l.trim() !== '')?.trim() ?? ''
  const estructura: string[] = []
  const resultados: string[][] = []
  const titulos: string[] = []
  let bloque: string[] | null = null
  let vistas = 0

  for (const linea of lineas) {
    if (linea.trim() === '') {
      bloque = null
      continue
    }
    vistas += 1
    if (vistas === 1) continue
    if (ENTRADA.test(linea)) {
      bloque = [marcaDeEntrada(linea)]
      resultados.push(bloque)
      titulos.push(linea.trim())
      continue
    }
    if (bloque && /^ {2}/.test(linea)) {
      agregar(bloque, lineaDeResultado(linea))
      continue
    }
    bloque = null
    if (AVISO_DEL_DATO.some((p) => p.test(linea))) continue
    const campo = campoDeLinea(linea)
    if (campo !== null) estructura.push(campo)
    else if (esSeccion(linea)) estructura.push(normalizarDatos(linea))
  }
  return { primera, lineas: estructura, resultados, titulos }
}

// Lecturas cuyo texto publica una ficha que el portal reexporta, no un documento
// cerrado. Medido el 2026-12-05: MinEnergía renombró el PDF de la 40654 al
// reexportar la ficha, y el de la 83265 pasó de `_18000.pdf` a `_80457.pdf` entre
// dos peticiones del mismo día, así que sus datos vivos no se comparan byte a byte.
const LECTURAS_DE_FICHA: ReadonlySet<string> = new Set(['minenergia-leer-40654', 'minenergia-leer-83265-escaneo'])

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
