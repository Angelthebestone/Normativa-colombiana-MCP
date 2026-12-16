import { abreBloqueCitado, articulosAnunciados, NUM_ARTICULO } from '../parse/articulos.ts'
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

// El `:` es una errata medida en el Decreto 1625 de 2016 («ARTÍCULO 1:6.1.22.3.»).
const RE_ENCABEZADO = new RegExp(
  String.raw`(?:^|\n)[ \t]*(?:ART[IÍ]CULO|Art[ií]culo)[ \t]*(?=\d)(${NUM_ARTICULO}(?::\d[\d.]*)?)`,
  'g',
)
// Sin cortar en anexos, el último artículo se los lleva (CREG 174/2021: 61.000 chars).
const RE_ANEXO = /\n[ \t]*ANEXO(?:[ \t]+(\d+|[IVX]+|GENERAL|T[EÉ]CNICO))?[ \t]*(?=[.:\n])/g
const RE_FIN_EPIGRAFE = /\n[ \t]*(?:en (?:uso|ejercicio) de|considerando|consideraciones|que,? ?\n|el congreso de colombia|decreta|resuelve)/i

const numeroLimpio = (n: string): string =>
  n
    .replace(':', '.')
    .replace(/\.[A-Za-z]$/, '')
    .replace(/\.$/, '')
    .replace(/^0+(?=\d)/, '')

function iniciosDeArticulo(texto: string): Array<{ pos: number; numero: string }> {
  const inicios: Array<{ pos: number; numero: string }> = []
  let anunciados = new Set<string>()
  for (const m of texto.matchAll(RE_ENCABEZADO)) {
    const pos = m.index + (m[0].startsWith('\n') ? 1 : 0)
    const numero = numeroLimpio(m[1]!)
    const previo = texto.slice(Math.max(inicios.at(-1)?.pos ?? 0, pos - 300), pos)
    if (abreBloqueCitado(previo)) {
      for (const n of articulosAnunciados(previo)) anunciados.add(numeroLimpio(n))
      // El encabezado citado ya se consumió: si quedara anunciado, taparía el artículo propio de igual número que sigue.
      anunciados.delete(numero)
      continue
    }
    if (anunciados.delete(numero)) continue
    anunciados = new Set()
    inicios.push({ pos, numero })
  }
  return inicios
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

// Los lectores de texto plano no traen párrafos separados por línea en blanco: sin bloques, todo el documento
// entra como uno solo y `limite_caracteres` deja de paginar.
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

function partes(texto: string): Array<{ pos: number; rotulo: string }> {
  const articulos = iniciosDeArticulo(texto).map(({ pos, numero }) => ({ pos, rotulo: `Artículo ${numero}` }))
  const primero = articulos[0]?.pos
  if (primero === undefined) return []
  const anexos = [...texto.matchAll(RE_ANEXO)]
    .filter((m) => m.index > primero)
    .map((m) => ({ pos: m.index + 1, rotulo: m[1] ? `Anexo ${m[1]}` : 'Anexo' }))
  return [...articulos, ...anexos].sort((a, b) => a.pos - b.pos)
}

export function segmentar(texto: string): Documento {
  const inicios = partes(texto)
  if (!inicios.length) {
    const { epigrafe } = partirCabeza(texto.slice(0, 2000))
    return { epigrafe, considerandos: '', bloques: parrafos(texto) }
  }
  const bloques = inicios.map(({ pos, rotulo }, i) => ({
    rotulo,
    texto: texto.slice(pos, inicios[i + 1]?.pos ?? texto.length).trim(),
  }))
  return { ...partirCabeza(texto.slice(0, inicios[0]!.pos)), bloques }
}

export function paginar<B extends Bloque>(bloques: ReadonlyArray<B>, desde: number, limite: number): Pagina<B> {
  const elegidos: B[] = []
  let usados = 0
  let i = desde
  while (i < bloques.length && (elegidos.length === 0 || usados < limite)) {
    elegidos.push(bloques[i]!)
    usados += bloques[i]!.texto.length
    i++
  }
  return { bloques: elegidos, desde, siguiente: i < bloques.length ? i : null, total: bloques.length }
}

const normalizar = (s: string): string => sinTildes(s).toLowerCase()

const escapar = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Palabra completa: «elegido» no casa dentro de «elegidos». Sin tildes y en minúsculas, como el texto.
const palabraCompleta = (frase: string): RegExp => new RegExp(`(?<![a-z0-9ñ])${escapar(frase)}(?![a-z0-9ñ])`)

// Las palabras vacías no se exigen: impedían hallar una frase dicha con otros artículos o preposiciones.
const palabrasDeBusqueda = (termino: string): string[] => sinVacias(normalizar(termino).split(/[^a-z0-9ñ]+/).filter(Boolean))

/**
 * Bloques que contienen todas las palabras significativas como palabras completas o, con `exacto`, la frase
 * literal (palabras vacías incluidas). O(n·m) sobre n bloques y m palabras.
 *
 * @example buscarBloques(bloques, 'ser elegido') // no casa «elegidos»
 */
export function buscarBloques<B extends Bloque>(
  bloques: ReadonlyArray<B>,
  termino: string,
  opciones: { readonly exacto?: boolean } = {},
): B[] {
  const patrones = opciones.exacto
    ? [palabraCompleta(normalizar(termino).replace(/\s+/g, ' ').trim())]
    : palabrasDeBusqueda(termino).map(palabraCompleta)
  if (!patrones.length) return []
  return bloques.filter((b) => {
    const t = normalizar(b.texto).replace(/\s+/g, ' ')
    return patrones.every((p) => p.test(t))
  })
}

// Un anexo se pide con su rótulo, «Anexo 3» o «Anexo general»: la respuesta lista esos rótulos junto a los de los artículos.
function anexoPorRotulo(bloques: ReadonlyArray<Bloque>, pedido: string): Bloque | null {
  const buscado = normalizar(pedido.replace(/\s+/g, ' ').trim())
  return bloques.find((b) => normalizar(b.rotulo) === buscado) ?? null
}

/** «Artículo 2.4.1» → «2.4.1»: el número tal como lo piden `articulos` y el Senado. */
export const numeroDeRotulo = (rotulo: string): string => rotulo.replace(/^Art[ií]culo\s+/i, '')

export function articuloPorNumero(bloques: ReadonlyArray<Bloque>, numero: string): Bloque | null {
  if (/^\s*anexo/i.test(numero)) return anexoPorRotulo(bloques, numero)
  const buscado = `Artículo ${numeroLimpio(numero.replace(/[^\d.\-A-Za-z]/g, ''))}`
  return bloques.find((b) => b.rotulo === buscado) ?? bloques.find((b) => b.rotulo === `${buscado}o`) ?? null
}

const NUMERAL = /^\s*(\d{1,2})\.\s/

/**
 * Numerales que faltan en la numeración de un bloque: el `k` cuyo anterior inmediato es `k-1` y el siguiente
 * `k+1`, y el 1 solo cuando la lista se abre en este bloque —hay un texto introductorio con dos puntos antes
 * del primer numeral— y ese primer numeral es el 2 seguido del 3. Sin esa introducción el bloque continúa una
 * lista abierta en el bloque anterior: arranca en «2.» porque el 1 quedó antes, no porque la fuente lo perdiera.
 * Medido el 2026-12-15: el Gestor publica el artículo 40 de la Constitución sin el numeral 1 («Elegir y ser
 * elegido»); no está en su HTML, así que aquí solo se detecta y `completarDelSenado` lo sustituye cuando hay
 * copia. Mirar solo saltos de uno evita confundir listas que reinician. O(n) en líneas.
 *
 * @example numeralesQueFaltan('puede:\n2. Tomar parte\n3. Constituir') // [1]
 * @example numeralesQueFaltan('2. Tomar parte\n3. Constituir') // []: continuación, el 1 está en el bloque anterior
 */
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
  // Sin dos puntos que introduzcan la lista, el «2.» continúa la del bloque anterior: el 1 no se perdió aquí.
  const alInicio = numeros[0] === 2 && numeros[1] === 3 && /:/.test(introduccion) ? [1] : []
  const saltos = numeros.slice(1).flatMap((n, i) => {
    const previo = numeros[i] ?? n
    return n - previo === 2 ? [previo + 1] : []
  })
  return [...alInicio, ...saltos]
}
