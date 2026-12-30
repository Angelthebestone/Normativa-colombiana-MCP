/**
 * La forma de una salida: lo que queda de un texto sin los datos que el portal cambia al publicar.
 * Ejemplo: `formaDe('Lista de normas.
Fuente: Gestor

- Ley 909 de 2004
  ref: gestor:14861
  https://x/1')`.
 */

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
export const AVISO_DEL_DATO: ReadonlyArray<RegExp> = [
  /^Consultadas sin resultado: /, // mintic-resolucion-227.txt
  /^No se pudo consultar: /, // ansv-resolucion-912.txt: la fuente no respondió, es la red
  /^(?:No hay|Hay) más\b/, // anla-tema-licencia.txt: el portal publicó la página siguiente
  /^Esto no prueba que /, // tema-sin-resultados.txt: aparece mientras no haya resultados
  /^Y un vacío aquí NO prueba /, // diario-oficial-ley-909.txt
]

// Lecturas cuyo texto publica una ficha que el portal reexporta, no un documento
// cerrado. Medido el 2026-12-05: MinEnergía renombró el PDF de la 40654 al
// reexportar la ficha, y el de la 83265 pasó de `_18000.pdf` a `_80457.pdf` entre
// dos peticiones del mismo día, así que sus datos vivos no se comparan byte a byte.
// Los normogramas de la DIAN, la CREG y la Supersalud añaden a la ficha el resumen de notas de vigencia, que crece
// cada vez que se publica una modificación (medido el 2026-12-06: el Decreto 1165/2019 ya lista el 218 de 2026).
export const LECTURAS_DE_FICHA: ReadonlySet<string> = new Set([
  'minenergia-leer-40654',
  'minenergia-leer-83265-escaneo',
  'dian-decreto-1165-2019',
  'dian-resolucion-46-2019',
  'dian-decreto-1165-notas',
  'supersalud-leer-con-notas',
  'creg-174-leer',
  'creg-174-buscar-en-texto',
  'creg-174-anexo-1',
  'gestor-anexos-enlazados',
  'gestor-anexo-leer',
  'dian-respaldo-decreto-2147',
  // El estado y los documentos de un proyecto los cambia el trámite.
  'proyectos-leer-camara',
  'proyectos-leer-senado-reforma-laboral',
  'proyectos-leer-senado-300-pdf',
  'proyectos-leer-sucop',
  'proyectos-leer-camara-word',
  'proyectos-leer-sucop-antiguo',
  'proyectos-leer-acto-camara',
  'proyectos-leer-senado-acumulado',
  'proyectos-leer-camara-documento',
])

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
export function campoDeLinea(linea: string): string | null {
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

export const esSeccion = (linea: string): boolean => SECCIONES.some((p) => p.test(linea))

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
