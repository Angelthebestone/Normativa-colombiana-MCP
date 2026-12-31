import { recordando } from '../cache/memoria.ts'
import { abreBloqueCitado, articulosAnunciados, NUM_ARTICULO } from '../parse/secciones.ts'
import { sinTildes } from '../parse/texto.ts'
import { sinVacias } from '../parse/stopwords.ts'

export type Bloque = { readonly rotulo: string; readonly texto: string }

export type Documento = {
  readonly epigrafe: string
  readonly considerandos: string
  readonly bloques: ReadonlyArray<Bloque>
}

export type Pagina<B extends Bloque = Bloque> = {
  readonly bloques: ReadonlyArray<B>
  readonly desde: number
  readonly siguiente: number | null
  readonly total: number
}

// El Gestor abre el texto derogado con comilla: «"Artículo 1.» (Ley 9 de 1989, medido el 2026-12-29).
// Erratas medidas el 2026-12-29 (no se admiten otras): «ARTÍTCULO 81» (D. 1260/70), «ARTICUL0 309» (Ley 5/92) y la «í» minúscula del OCR (Ley 1873/17).
// El Senado escribe «ARTÍCULO <63-1>» los artículos que la Ley 5 adiciona sin numerar.
const RE_ENCABEZADO = new RegExp(
  String.raw`(?:^|\n)[ \t]*["“”«»]?[ \t]*(?:ART[IÍií][Cc]ULO\s+(?=<?\d+[ \t]*[A-Za-z]?[ \t]*[-–.º°o>])|ART[IÍií][Cc]ULO[ \t]*|ARTÍTCULO[ \t]*|ARTICUL0[ \t]*|Art[ií]culo[ \t]*|(?:ART[IÍií][Cc]ULO|Art[ií]culo)\.[ \t]*(?=\d+[ \t]*[.º°o])|(Art)\.[ \t]*(?=\d+[ \t]*[º°o]?\.))(?:(TRANSITORIO)\s+)?<?(?=\d)(${NUM_ARTICULO}(?::\d[\d.]*)?)>?`,
  'g',
)
const RE_ANEXO = /\n[ \t]*ANEXO(?:[ \t]+(\d+|[IVX]+|GENERAL|T[EÉ]CNICO))?[ \t]*(?=[.:\n])/g
// La Ley 685 de 2001 cierra con un artículo sin número: «Artículo Nuevo.» (medido el 2026-12-29).
const RE_ARTICULO_NUEVO = /\n[ \t]*(?:Art[ií]culo[ \t]+Nuevo|ART[IÍ]CULO[ \t]+NUEVO)\b/g
// La Constitución y varios códigos traen «ARTÍCULO TRANSITORIO.» sin número, que es otro artículo (Ley 769: «TRANSITORÍO»; medido el 2026-12-29).
const TRANSITORIO_SIN_NUMERO = 'Artículo transitorio (sin número)'
const RE_TRANSITORIO_SUELTO = /\n[ \t]*ART[IÍ]CULO[ \t]+TRANSITOR[IÍ]O(?=[ \t]*(?:[.(<]|\n)|[ \t]+[IVXL]+\.)/g
// La Constitución de 1886 numera sus transitorios con letra: «Artículo A.-».
const RE_TRANSITORIOS = /^[^\n]*DISPOSICIONES TRANSITORIAS[^\n]*$/m
const RE_CON_LETRA = /^[ \t]*Art[ií]culo[ \t]+([A-ZÑ])[ \t]*\./gm
const RE_FIN_EPIGRAFE = /\n[ \t]*(?:en (?:uso|ejercicio) de|considerando|consideraciones|que,? ?\n|el congreso de colombia|decreta|resuelve)/i

const numeroLimpio = (n: string): string =>
  n
    .replace(':', '.')
    .replace(/\s+/g, '')
    .replace(/\.[A-Za-z]$/, '')
    .replace(/\.$/, '')
    .replace(/^0+(?=\d)/, '')

const inicioDeEncabezado = (texto: string, m: RegExpMatchArray): number => {
  let pos = m.index! + (m[0].startsWith('\n') ? 1 : 0)
  while (pos < texto.length && /[\s"“”«»]/.test(texto[pos]!)) pos += 1
  return pos
}

type Inicio = { readonly pos: number; readonly numero: string }
type Encabezado = Inicio & { readonly abreviado: boolean; readonly entreComillas: boolean }

// «Artículo 76 de la Constitución… quedará así» es cita, no artículo de este acto (AL 1 de 1968); «ARTÍCULO 1. DEL OBJETO» sí lo es (Ley 80): medido el 2026-12-29.
const RE_REMISION = /^(?:ART[IÍ]CULO|Art[ií]culo)\s+\d(?:[\d.]*[\dA-Za-z])?\s+de(?:l| la| las| los)\s/
const ENTERO = /^\d+$/
const esElMismoConLetra = (previo: string, actual: string): boolean => actual.replace(/(?:[A-Za-z]|-\d+)$/, '') === previo
const sigueCuenta = (previo: string | undefined, actual: string): boolean =>
  ENTERO.test(previo ?? '') && ENTERO.test(actual) && Number(actual) === Number(previo) + 1

// «555-2» → «555-3»: la serie con guion también cuenta.
const sigueSerie = (previo: string | undefined, actual: string): boolean => {
  const [a, b] = [previo, actual].map((n) => /^(\d+)-(\d+)$/.exec(n ?? ''))
  return Boolean(a && b && a[1] === b[1] && Number(b[2]) === Number(a[2]) + 1)
}

function encabezadoConComilla(texto: string, pos: number): boolean {
  let i = pos - 1
  while (i >= 0 && /[ \t]/.test(texto[i]!)) i -= 1
  return i >= 0 && /["“”«»]/.test(texto[i]!)
}

// Tras «quedará así» los ARTÍCULO siguientes son de la norma citada hasta que reaparece el número propio (Ley 5 de 1975, medido el 2026-12-29).
// Si ese número coincide con el artículo reformado y el encabezado va entre comillas, sigue siendo cita (Ley 2466 de 2025, art. 2).
// Sin el número propio más adelante no hay cita que cerrar: el artículo falta o es el último, y callar los siguientes sería peor.
function citadoTrasQuedaraAsi(texto: string, previo: Inicio | undefined, { pos, numero }: Inicio, ultimaVez: ReadonlyMap<string, number>): boolean {
  if (!previo || !ENTERO.test(previo.numero)) return false
  const cuerpo = texto.slice(previo.pos, pos)
  if (!/quedar[áa]n?\s+as[íi]|del siguiente tenor/i.test(cuerpo)) return false
  if (!sigueCuenta(previo.numero, numero)) return !esElMismoConLetra(previo.numero, numero) && (ultimaVez.get(String(Number(previo.numero) + 1)) ?? -1) > pos
  return encabezadoConComilla(texto, pos) && articulosAnunciados(cuerpo).has(numero)
}

/** Una cita de otra norma que parece encabezado: entre comillas o abreviada («Art. 6» partido de renglón), si no sigue la cuenta o si el artículo propio de ese número está escrito aparte. */
function esCitaDeOtraNorma({ abreviado, entreComillas, numero }: Encabezado, previo: string | undefined, numeros: { readonly plenos: ReadonlySet<string>; readonly todos: ReadonlySet<string> }): boolean {
  if (!abreviado && !entreComillas) return false
  if ((!sigueCuenta(previo ?? '0', numero) && !sigueSerie(previo, numero)) || numeros.plenos.has(numero)) return true
  // Un «Art. 1» solo abre una norma si también hay un 2.
  return abreviado && !previo && !numeros.todos.has('2')
}

/** La redacción anterior que delimitó el adaptador. El «TEXTO ANTERIOR: …» que escribe el portal no dice dónde acaba (Constitución, art. 176; medido el 2026-12-29) y se deja como está. */
export const RE_TEXTO_ANTERIOR = /TEXTO ANTERIOR:\n(?:(?!TEXTO ANTERIOR:\n)[\s\S])*?FIN DEL TEXTO ANTERIOR/g

// O(n): cada encabezado se mira una vez; el último lugar de cada número sale de un índice.
function iniciosDeArticulo(texto: string): Inicio[] {
  const inicios: Inicio[] = []
  let anunciados = new Set<string>()
  const encabezados: ReadonlyArray<Encabezado> = [...texto.matchAll(RE_ENCABEZADO)].map((m) => ({ abreviado: Boolean(m[1]), entreComillas: /["“”«»]/.test(m[0]), pos: inicioDeEncabezado(texto, m), numero: `${m[2] ? 'transitorio ' : ''}${numeroLimpio(m[3]!)}` }))
  const ultimaVez = new Map(encabezados.map((e) => [e.numero, e.pos]))
  const anteriores = [...texto.matchAll(RE_TEXTO_ANTERIOR)].map((m) => [m.index, m.index + m[0].length] as const)
  const numeros = { todos: new Set(ultimaVez.keys()), plenos: new Set(encabezados.flatMap((e) => (e.abreviado || e.entreComillas ? [] : [e.numero]))) }
  for (const encabezado of encabezados) {
    const { pos, numero } = encabezado
    if (esCitaDeOtraNorma(encabezado, inicios.at(-1)?.numero, numeros)) continue
    if (citadoTrasQuedaraAsi(texto, inicios.at(-1), { pos, numero }, ultimaVez)) continue
    if (anteriores.some(([desde, hasta]) => pos > desde && pos < hasta)) continue
    if (RE_REMISION.test(texto.slice(pos, pos + 60))) continue
    const previo = texto.slice(Math.max(inicios.at(-1)?.pos ?? 0, pos - 300), pos)
    if (abreBloqueCitado(previo)) {
      for (const n of articulosAnunciados(previo)) anunciados.add(numeroLimpio(n))
      anunciados.delete(numero)
      continue
    }
    if (anunciados.delete(numero)) continue
    anunciados = new Set()
    inicios.push({ pos, numero })
  }
  return inicios
}

type EnSerie = { readonly prefijo: string; readonly orden: number }
const RE_EN_SERIE = /^((?:\d+\.)*)(\d+)[oº°]?$/

function enSerie(numero: string): EnSerie | null {
  const m = RE_EN_SERIE.exec(numero)
  return m && { prefijo: m[1]!, orden: Number(m[2]) }
}

// Un salto mayor es de una norma que copia artículos sueltos de otra, no una pérdida.
const SALTO_MAXIMO = 15

/** Los números que faltan entre dos artículos seguidos. @example numerosEntre('2.1.4', '2.1.6') // ['2.1.5'] */
export function numerosEntre(antes: string, despues: string): string[] {
  const [a, b] = [enSerie(antes), enSerie(despues)]
  if (!a || !b || a.prefijo !== b.prefijo || b.orden - a.orden > SALTO_MAXIMO) return []
  return Array.from({ length: Math.max(0, b.orden - a.orden - 1) }, (_, i) => `${a.prefijo}${a.orden + i + 1}`)
}

// Entre sus dos vecinos se admite lo que suelto sería una cita: tras «:», tras un punto en el mismo renglón o con errata («ARTCULO 14», «ART1CULO 66», «ARTÍCULO ULO 2.8.10.3», «ARTÍCULO: 36»; medido el 2026-12-30).
const RE_ERRATA = /^AR?T?[IO1]?T?[IO1]?C?U?L?[O0]$/
const RE_TRAS_LA_FIRMA = /c[uú]mplase|publ[ií]quese|\n\* \* \*/i
const RE_PALABRA_PEGADA = String.raw`(?:(^|\n)[^\n\p{L}\d"“”«»]{0,4}|[.;>)\d][ \t]+(?=ART[IÍ]CULO|Art[ií]culo))(\p{L}[\p{L}\d]{4,9})(?:[ \t]+ULO)?[ \t]*(?:[.:·][ \t]*|\n)?`

type Tramo = { readonly desde: number; readonly hasta: number; readonly numero: string; readonly alFinal: boolean }

function encabezadoPegado(texto: string, { desde, hasta, numero, alFinal }: Tramo): Inicio | null {
  const cifra = numero.replaceAll('.', String.raw`[ \t]?\.[ \t]?`)
  const re = new RegExp(String.raw`${RE_PALABRA_PEGADA}${cifra}([oº°]?)(?![\p{L}\d]|[.-]\d)[ \t]*([.:<(–-](?:[ \t]*\S)?|\n|\p{Lu}|$)`, 'gu')
  for (const m of texto.slice(desde, hasta).matchAll(re)) {
    const palabra = sinTildes(m[2]!).toUpperCase()
    const pos = desde + m.index + m[0].indexOf(m[2]!)
    const puntuado = (alFinal ? /^[.:<(–-][ \t]*\S/ : /^[.:<(–-]/).test(m[4]!)
    if (palabra.length < 6 || !RE_ERRATA.test(palabra) || (!puntuado && (alFinal || m[1] === undefined))) continue
    // Tras el último artículo, lo que sigue a la firma son notas y anexos.
    if (alFinal && RE_TRAS_LA_FIRMA.test(texto.slice(desde, pos))) return null
    if (!articulosAnunciados(texto.slice(Math.max(desde, pos - 300), pos)).has(numero)) return { pos, numero: `${numero}${m[3] === 'o' ? 'o' : ''}` }
  }
  return null
}

/** Los artículos pegados al último de una serie, uno tras otro mientras siga la cuenta. */
function pegadosAlFinal(texto: string, ultimo: Inicio, hasta: number): Inicio[] {
  const serie = enSerie(ultimo.numero)
  const hallados: Inicio[] = []
  for (let desde = ultimo.pos + 1, orden = (serie?.orden ?? 0) + 1; serie; orden++) {
    const pegado = encabezadoPegado(texto, { desde, hasta, numero: `${serie.prefijo}${orden}`, alFinal: true })
    if (!pegado) break
    hallados.push(pegado)
    desde = pegado.pos + 1
  }
  return hallados
}

function pegadosEntre(texto: string, actual: Inicio, siguiente: Inicio): Inicio[] {
  const hallados: Inicio[] = []
  for (const numero of numerosEntre(actual.numero, siguiente.numero)) {
    const pegado = encabezadoPegado(texto, { desde: (hallados.at(-1) ?? actual).pos + 1, hasta: siguiente.pos, numero, alFinal: false })
    if (pegado) hallados.push(pegado)
  }
  return hallados
}

function sigueLaSerie(actual: Inicio, siguiente: Inicio): boolean {
  const [a, b] = [enSerie(actual.numero), enSerie(siguiente.numero)]
  return Boolean(a && b && a.prefijo === b.prefijo && b.orden > a.orden)
}

/** Añade los artículos que faltan en la cuenta y cuyo encabezado quedó dentro del anterior. O(n) sobre el texto por cada número que falta. */
function conPegados(texto: string, inicios: ReadonlyArray<Inicio>): Inicio[] {
  const anteriores = [...texto.matchAll(RE_TEXTO_ANTERIOR)].map((m) => [m.index, m.index + m[0].length] as const)
  const esAnterior = ({ pos }: Inicio): boolean => anteriores.some(([desde, hasta]) => pos > desde && pos < hasta)
  return inicios.flatMap((actual, i) => {
    const siguiente = inicios[i + 1]
    const pegados = siguiente && sigueLaSerie(actual, siguiente) ? pegadosEntre(texto, actual, siguiente) : pegadosAlFinal(texto, actual, siguiente?.pos ?? texto.length)
    return [actual, ...pegados.filter((p) => !esAnterior(p))]
  })
}

// La fórmula va sola en su renglón o cierra una frase («…este Despacho, RESUELVE»).
const RE_DISPOSITIVA = /(?:^|[,;:])[ \t]*(?:RESUELVE|DECRETA|ACUERDA|DISPONE)[ \t]*:?[ \t]*$/m

const RE_ORDINAL = /\n[ \t]*ART[IÍ]CULO[ \t]+((?:(?:D[EÉ]CIMO|VIG[EÉ]SIMO|TRIG[EÉ]SIMO)[ \t]*)?(?:PRIMERO|SEGUNDO|TERCERO|CUARTO|QUINTO|SEXTO|S[EÉ]PTIMO|OCTAVO|NOVENO)|UND[EÉ]CIMO|DUOD[EÉ]CIMO|D[EÉ]CIMO|VIG[EÉ]SIMO|TRIG[EÉ]SIMO|[ÚU]NICO)(?=[ \t]*[.:°º\-–])/g

const UNIDADES = ['PRIMERO', 'SEGUNDO', 'TERCERO', 'CUARTO', 'QUINTO', 'SEXTO', 'SEPTIMO', 'OCTAVO', 'NOVENO'] as const
const DECENAS = ['DECIMO', 'VIGESIMO', 'TRIGESIMO'] as const
const SUELTOS: Readonly<Record<string, number>> = { UNICO: 1, UNDECIMO: 11, DUODECIMO: 12 }

/** «DÉCIMO PRIMERO» → 11; «ÚNICO» → 1. */
function valorOrdinal(ordinal: string): number {
  const llano = ordinal.normalize('NFD').replace(/[^A-Z]/g, '')
  const decena = DECENAS.findIndex((d) => llano.startsWith(d))
  const resto = decena < 0 ? llano : llano.slice(DECENAS[decena]!.length)
  return SUELTOS[llano] ?? (decena + 1) * 10 + UNIDADES.findIndex((u) => u === resto) + 1
}

/** Los «ARTÍCULO PRIMERO», «SEGUNDO»… de la parte resolutiva, en su orden; los que rompen la serie son citas. */
function enLetras(texto: string, corte: number): Inicio[] {
  const hallados: Inicio[] = []
  for (const m of texto.slice(corte).matchAll(RE_ORDINAL)) {
    if (valorOrdinal(m[1]!) !== hallados.length + 1) continue
    hallados.push({ pos: inicioDeEncabezado(texto.slice(corte), m) + corte, numero: String(hallados.length + 1) })
  }
  return hallados
}

/** Sin los artículos de otras normas que copian los considerandos: los propios empiezan en el 1 o en «PRIMERO», tras «RESUELVE». */
function propios(texto: string, inicios: ReturnType<typeof iniciosDeArticulo>): typeof inicios {
  const corte = RE_DISPOSITIVA.exec(texto)?.index
  if (corte === undefined) return inicios
  const tras = inicios.filter((a) => a.pos > corte)
  const letras = tras.some((a) => a.numero === '1') ? [] : enLetras(texto, corte)
  if (letras.length) return letras
  return inicios[0]?.numero !== '1' && tras[0]?.numero === '1' ? tras : inicios
}

function partirCabeza(cabeza: string): { epigrafe: string; considerandos: string } {
  const m = RE_FIN_EPIGRAFE.exec(cabeza)
  if (!m || m.index < 20) return { epigrafe: cabeza.trim(), considerandos: '' }
  return { epigrafe: cabeza.slice(0, m.index).trim(), considerandos: cabeza.slice(m.index).trim() }
}

export const parrafos = (texto: string): Bloque[] =>
  texto
    .split(/\n\s*\n/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t, i) => ({ rotulo: `Párrafo ${i + 1}`, texto: t }))

const PARRAFO_MAXIMO = 2000

/** Los párrafos de un acto sin artículos; el texto de un PDF llega sin líneas en blanco y se corta por renglones. */
const parrafosAcotados = (texto: string): Bloque[] =>
  parrafos(parrafos(texto).map((p) => (p.texto.length > PARRAFO_MAXIMO ? enBloquesDeLineas(p.texto.split('\n'), PARRAFO_MAXIMO) : p.texto)).join('\n\n'))

export function enBloquesDeLineas(lineas: ReadonlyArray<string>, maximo = 600): string {
  const bloques: string[] = []
  let actual: string[] = []
  let usados = 0
  const cerrar = (): void => {
    if (!actual.length) return
    bloques.push(actual.join('\n'))
    actual = []
    usados = 0
  }
  for (const linea of lineas) {
    const limpia = linea.trimEnd()
    if (!limpia) {
      cerrar()
      continue
    }
    if (actual.length && usados + limpia.length + 1 > maximo) cerrar()
    actual.push(limpia)
    usados += limpia.length + 1
  }
  cerrar()
  return bloques.join('\n\n')
}

function transitoriosConLetra(texto: string): Array<{ pos: number; rotulo: string }> {
  const titulo = RE_TRANSITORIOS.exec(texto)
  if (!titulo) return []
  return [...texto.matchAll(RE_CON_LETRA)].filter((m) => m.index > titulo.index).map((m) => ({ pos: m.index, rotulo: `Artículo transitorio ${m[1]}` }))
}

// «Adiciónese un artículo a la Ley 5…» y debajo «Artículo Nuevo.»: es el texto que se adiciona, no uno propio (Ley 2390 de 2024).
const RE_ADICIONA = /adici[oó]n(?:ese|a|ase|ar[aá])\s+(?:un|el)\s+(?:nuevo\s+)?art[íi]culo\b/i

/** Los artículos sin número que van tras el primero, salvo los que otro artículo cita. O(n·a). */
function sinNumero(texto: string, articulos: ReadonlyArray<{ readonly pos: number }>): Array<{ pos: number; rotulo: string }> {
  const citado = (pos: number): boolean => {
    const anterior = articulos.findLast((a) => a.pos < pos)!.pos
    return abreBloqueCitado(texto.slice(Math.max(0, pos - 300), pos)) || RE_ADICIONA.test(texto.slice(anterior, pos))
  }
  const hallados = (re: RegExp, rotulo: string) => [...texto.matchAll(re)]
    .filter((m) => m.index > articulos[0]!.pos && !citado(m.index))
    .map((m) => ({ pos: m.index + 1, rotulo }))
  return [...hallados(RE_ARTICULO_NUEVO, 'Artículo Nuevo'), ...hallados(RE_TRANSITORIO_SUELTO, TRANSITORIO_SIN_NUMERO)]
}

function partes(texto: string): Array<{ pos: number; rotulo: string }> {
  const numerados = conPegados(texto, propios(texto, iniciosDeArticulo(texto))).map(({ pos, numero }) => ({ pos, rotulo: `Artículo ${numero}` }))
  const articulos = numerados.length ? [...numerados, ...transitoriosConLetra(texto)] : []
  const primero = articulos[0]?.pos
  if (primero === undefined) return []
  const anexos = [...texto.matchAll(RE_ANEXO)]
    .filter((m) => m.index > primero)
    .map((m) => ({ pos: m.index + 1, rotulo: m[1] ? `Anexo ${m[1]}` : 'Anexo' }))
  return [...articulos, ...anexos, ...sinNumero(texto, articulos)].sort((a, b) => a.pos - b.pos)
}

const RE_ROTULO = /^(?:LIBRO|PARTE|T[IÍ]TULO|CAP[IÍ]TULO|SECCI[OÓ]N|Libro|Parte|T[ií]tulo|Cap[ií]tulo|Secci[oó]n)\s+(?:[IVXLC]+|\d+|PRIMER[OA]?|SEGUND[OA]|TERCER[OA]?|CUART[OA]|QUINT[OA]|PRELIMINAR|[ÚU]NIC[OA]|FINAL)\b[^a-záéíóúñ]{0,90}$/
const RE_EN_MAYUSCULAS = /^(?=[^a-záéíóúñ]{4,100}$)(?=.*[A-ZÁÉÍÓÚÑ]{3})[A-ZÁÉÍÓÚÑ]/
// También van en mayúsculas el estado del artículo, sus partes, las tablas y las marcas de nota o anexo (⟦).
const RE_NO_ES_ROTULO = /\||⟦|[;:,]$|DEROGAD|EXEQUIBL|MODIFICAD|SUBROGAD|SUSPENDID|ANULAD|ADICIONAD|^(?:PAR[AÁ]GRAFO|ART[IÍ]CULO|NOTA|(?:FIN DEL )?TEXTO ANTERIOR)/
// Un renglón en mayúsculas puede ser del artículo («MINISTRO», «VER SENTENCIA C-355»): abre rótulos el de división, el que empieza «DE LA…» o el título solo tras una frase cerrada (Ley 909 de 2004, art. 5; medido el 2026-12-29).
const RE_ABRE_ROTULOS = /^(?:DEL?|DISPOSICION(?:ES)?)\s/
const RE_TITULO_SUELTO = /^(?:[^\d\s]+\s+){2,}[^\d\s]*[^\d\s.]$/
const esTituloSuelto = (l: string, anterior: string): boolean => RE_TITULO_SUELTO.test(l) && /[.)”"]$/.test(anterior)
// El rótulo de columna de un cuadro comparativo va con el artículo que abre la celda.
const RE_COLUMNA = /^\[Cuadro, columna (?:\d+ de \d+|sin identificar)\]$/
const RE_CIERRE_DEL_ACTO = /C[UÚ]MPLASE|PUBL[IÍ]QUESE/

const esRotulo = (l: string): boolean => RE_ROTULO.test(l) || (RE_EN_MAYUSCULAS.test(l) && !RE_NO_ES_ROTULO.test(l))

// Los códigos que titulan encima de cada artículo (D. 1 de 1984: «DESISTIMIENTO») lo hacen con una línea suelta en mayúsculas.
const RE_EPIGRAFE_SUELTO = /^[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ ,]{2,79}\.?$/
const esEpigrafeSuelto = (l: string): boolean => RE_EPIGRAFE_SUELTO.test(l) && !RE_NO_ES_ROTULO.test(l)

// Solo si es costumbre de la norma: una línea así en un artículo suelto puede ser suya y no se mueve.
function titulaEncima(bloques: ReadonlyArray<Bloque>): boolean {
  const cuantos = bloques.filter((b) => esEpigrafeSuelto(b.texto.slice(b.texto.lastIndexOf('\n') + 1).trim())).length
  return cuantos >= 5 && cuantos >= bloques.length / 10
}

// Primer renglón de un título partido en dos («SUSPENSION DE GARANTIAS, / INTERPRETACION Y APLICACION», Ley 16 de 1972).
const RE_RENGLON_QUE_SIGUE = /^[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ ]{2,79},$/

/** Dónde empiezan los rótulos de sección que cierran un artículo y encabezan el siguiente. */
function inicioDeRotulos(lineas: ReadonlyArray<string>, abreAdemas: (linea: string) => boolean): number {
  let corte = lineas.length
  for (let i = lineas.length - 1; i > 0; i--) {
    const l = lineas[i]!.trim()
    if (RE_COLUMNA.test(l) && corte === lineas.length) return i
    if (corte < lineas.length && RE_RENGLON_QUE_SIGUE.test(l) && !lineas.slice(i + 1, corte).join('').trim()) {
      corte = i
      continue
    }
    if (esRotulo(l)) {
      if (RE_ROTULO.test(l) || RE_ABRE_ROTULOS.test(l) || abreAdemas(l) || esTituloSuelto(l, lineas.slice(0, i).findLast((x) => x.trim())?.trim() ?? '')) corte = i
      continue
    }
    // El subtítulo en minúsculas solo lo es si lo precede «CAPÍTULO II».
    if (l && !(l.length <= 100 && !/[.;:,]$/.test(l) && RE_ROTULO.test(lineas[i - 1]!.trim()))) break
  }
  return corte
}

function conRotulosAlSiguiente(bloques: ReadonlyArray<Bloque>): Bloque[] {
  const salida = [...bloques]
  const abreAdemas = titulaEncima(bloques) ? esEpigrafeSuelto : () => false
  for (let i = 0; i + 1 < salida.length; i++) {
    const lineas = salida[i]!.texto.split('\n')
    const corte = inicioDeRotulos(lineas, abreAdemas)
    const queda = lineas.slice(0, corte).join('\n').trim()
    if (corte === lineas.length || !salida[i + 1]!.rotulo.startsWith('Artículo') || !/[a-záéíóúñ]/.test(queda) || RE_CIERRE_DEL_ACTO.test(salida[i]!.texto)) continue
    salida[i] = { ...salida[i]!, texto: queda }
    salida[i + 1] = { ...salida[i + 1]!, texto: `${lineas.slice(corte).join('\n').trim()}\n${salida[i + 1]!.texto}` }
  }
  return salida
}

export function partirEnBloques(texto: string): Documento {
  const inicios = partes(texto)
  if (!inicios.length) return { epigrafe: '', considerandos: '', bloques: parrafosAcotados(texto) }
  const bloques = inicios.map(({ pos, rotulo }, i) => ({
    rotulo,
    texto: texto.slice(pos, inicios[i + 1]?.pos ?? texto.length).trim(),
  }))
  return { ...partirCabeza(texto.slice(0, inicios[0]!.pos)), bloques: conRotulosAlSiguiente(bloques) }
}

export const segmentar = recordando(partirEnBloques)

/** El texto en párrafos, para la doctrina: un concepto cita artículos ajenos y no tiene los suyos. */
export const segmentarDoctrina = recordando((texto): Documento => ({ epigrafe: '', considerandos: '', bloques: parrafosAcotados(texto) }))

export function paginar<B extends Bloque>(bloques: ReadonlyArray<B>, desde: number, limite: number): Pagina<B> {
  const elegidos: B[] = []
  let usados = 0
  let i = desde
  while (i < bloques.length && (elegidos.length === 0 || usados + bloques[i]!.texto.length <= limite)) {
    elegidos.push(bloques[i]!)
    usados += bloques[i]!.texto.length
    i++
  }
  return { bloques: elegidos, desde, siguiente: i < bloques.length ? i : null, total: bloques.length }
}

const normalizar = (s: string): string => sinTildes(s).toLowerCase()

const CON_TILDE: Readonly<Record<string, string>> = { a: '[aáàäâ]', e: '[eéèëê]', i: '[iíìïî]', o: '[oóòöô]', u: '[uúùüû]', n: '[nñ]', c: '[cç]', ' ': '\\s+' }
const LETRA = '[a-z0-9áàäâéèëêíìïîóòöôúùüûñç]'

const patronDe = (frase: string): string => [...frase].map((c) => CON_TILDE[c] ?? c.replace(/[.*+?^${}()|[\]\\]/, '\\$&')).join('')

// Busca sobre el texto tal cual, sin quitarle las tildes: normalizar cada bloque costaba más que la búsqueda.
const palabraCompleta = (frase: string): RegExp => new RegExp(`(?<!${LETRA})${patronDe(frase)}(?!${LETRA})`, 'i')

const palabrasDeBusqueda = (termino: string): string[] => sinVacias(normalizar(termino).split(/[^a-z0-9]+/).filter(Boolean))

type OpcionesDeBusqueda<B extends Bloque, L extends Bloque> = { readonly exacto?: boolean; readonly leer: (bloque: B) => L }

/** Los bloques que contienen el término, ya leídos con `leer`. */
export function buscarBloques<B extends Bloque, L extends Bloque>(bloques: ReadonlyArray<B>, termino: string, { exacto, leer }: OpcionesDeBusqueda<B, L>): L[] {
  const frase = normalizar(termino).replace(/\s+/g, ' ').trim()
  const patrones = (exacto ? [frase].filter(Boolean) : palabrasDeBusqueda(termino)).map(palabraCompleta)
  if (!patrones.length) return []
  // Leer un bloque solo quita notas: si le falta una palabra antes, también después.
  const sueltas = exacto ? frase.split(' ').map((p) => new RegExp(patronDe(p), 'i')) : patrones
  // El subrayado y la cursiva del portal salen como marcas y partirían una frase que sí está (Ley 769, art. 132).
  const sinMarcas = (t: string): string => t.replace(/__|\^\^/g, '')
  return bloques.flatMap((b) => {
    if (!sueltas.every((p) => p.test(b.texto))) return []
    const leido = leer(b)
    return patrones.every((p) => p.test(sinMarcas(leido.texto))) ? [leido] : []
  })
}

function anexoPorRotulo(bloques: ReadonlyArray<Bloque>, pedido: string): Bloque | null {
  const buscado = normalizar(pedido.replace(/\s+/g, ' ').trim())
  return bloques.find((b) => normalizar(b.rotulo) === buscado) ?? null
}

export const numeroDeRotulo = (rotulo: string): string => rotulo.replace(/^Art[ií]culo\s+/i, '')

type Numero = { readonly transitorio: boolean; readonly clave: string }

// «97a», «97-A» y «97A» son el mismo artículo; la «o» ordinal minúscula no es la letra «O» de «61O».
const claveDe = (numero: string): string => numero.replace(/(\d)o$/, '$1º').replace(/(\d)-(?=[A-Za-z]$)/, '$1').toUpperCase()

/** Cómo se compara un número pedido o de rótulo: «5 transitorio» es el transitorio 5 y «12 1» es 12-1, nunca 121. */
export function numeroDeBusqueda(pedido: string): Numero {
  const transitorio = /\btransitorio\b/i.test(pedido)
  const sinPalabra = pedido.replace(/\btransitorio\b/i, '').trim().replace(/(\d)\s+(?=\d)/g, '$1-')
  return { transitorio, clave: claveDe(numeroLimpio(sinPalabra.replace(/[^\d.:\-A-Za-zÑñ]/g, ''))) }
}

/** El encabezado de ese número en un texto que no se partió ahí («ARTÍCULO 179 A»); una cita dentro de un renglón no lo es. */
export function encabezadoSuelto(texto: string, numero: string): string | null {
  const partes = numeroDeBusqueda(numero).clave.match(/\d+|[A-ZÑ]+/g)
  if (!partes) return null
  const cifra = partes.join(String.raw`[ \t]*[-–.:]?[ \t]*`)
  const re = new RegExp(String.raw`(?:^|\n)[ \t]*["“”«»]?[ \t]*((?:ART[IÍií]CULO|Art[ií]culo|ART\.|Art\.)[ \t]*${cifra}o?)(?![\dA-Za-zÑñ]|[-–.:][ \t]*\d|[ \t]*[-–]?[ \t]*[A-ZÑ]\b)(?=[ \t]*(?:[-–.:º°"“”«»(A-ZÁÉÍÓÚÑ]|\n|$))`)
  return re.exec(texto)?.[1]?.replace(/\s+/g, ' ') ?? null
}

/** Los bloques con ese número: un decreto que adopta un código trae dos artículos 1, el suyo y el del código. */
export function articulosPorNumero(bloques: ReadonlyArray<Bloque>, numero: string): ReadonlyArray<Bloque> {
  if (/^\s*anexo/i.test(numero)) return [anexoPorRotulo(bloques, numero)].filter((b) => b !== null)
  const { transitorio, clave } = numeroDeBusqueda(numero)
  const delGrupo = bloques.flatMap((b) => {
    const rotulo = numeroDeRotulo(b.rotulo)
    if (!b.rotulo.startsWith('Artículo ') || rotulo.startsWith('transitorio ') !== transitorio) return []
    return [{ b, clave: claveDe(rotulo.replace(/^transitorio /, '')) }]
  })
  const con = (claves: ReadonlyArray<string>) => delGrupo.filter((x) => claves.includes(x.clave)).map((x) => x.b)
  // La Constitución trae dos series de transitorios, «1» (1991) y «1o» (AL 1 de 2017): se entregan las dos.
  if (transitorio && !clave) return bloques.filter((b) => b.rotulo === TRANSITORIO_SIN_NUMERO)
  if (transitorio) return con([clave, `${clave}º`])
  const iguales = con([clave])
  return iguales.length ? iguales : con([`${clave}º`])
}

export const articuloPorNumero = (bloques: ReadonlyArray<Bloque>, numero: string): Bloque | null => articulosPorNumero(bloques, numero)[0] ?? null

// «2.Quienes…» también es un numeral (Decreto 591 de 1977); «2.000» no.
const NUMERAL = /^\s*(\d{1,2})[a-zº°]?\.(?!\d)/

export function numeralesQueFaltan(texto: string): number[] {
  const lineas = texto.split('\n')
  const numeros: number[] = []
  let primeraLineaNumeral = -1
  lineas.forEach((l, i) => {
    const m = NUMERAL.exec(l)
    if (!m) return
    numeros.push(Number(m[1]))
    if (primeraLineaNumeral === -1) primeraLineaNumeral = i
  })
  const introduccion = primeraLineaNumeral > 0 ? lineas.slice(0, primeraLineaNumeral).join('\n') : ''
  const alInicio = numeros[0] === 2 && numeros[1] === 3 && /:/.test(introduccion) ? [1] : []
  const saltos = numeros.slice(1).flatMap((n, i) => {
    const previo = numeros[i] ?? n
    return n - previo === 2 ? [previo + 1] : []
  })
  return [...alInicio, ...saltos]
}
