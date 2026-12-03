import { abreBloqueCitado, articulosAnunciados, NUM_ARTICULO } from './parse/articulos.ts'
import { sinTildes } from './parse/texto.ts'

/** Unidad mínima de lectura: un artículo entero o, si la norma no tiene artículos, un párrafo. */
export type Bloque = { readonly rotulo: string; readonly texto: string }

/**
 * Una norma partida para leerla en el orden útil: de qué trata, luego el
 * articulado. Los considerandos se guardan aparte porque son la parte larga que
 * nadie pide primero (la Resolución CREG 174 de 2021 gasta 40.000 caracteres en
 * ellos antes del artículo 1).
 */
export type Documento = {
  readonly epigrafe: string
  readonly considerandos: string
  readonly bloques: ReadonlyArray<Bloque>
}

export type Pagina = {
  readonly bloques: ReadonlyArray<Bloque>
  readonly desde: number
  readonly siguiente: number | null
  readonly total: number
}

const RE_ENCABEZADO = new RegExp(String.raw`(?:^|\n)[ \t]*(?:ART[IÍ]CULO|Art[ií]culo)[ \t]*(?=\d)(${NUM_ARTICULO})`, 'g')
const RE_FIN_EPIGRAFE = /\n[ \t]*(?:en (?:uso|ejercicio) de|considerando|consideraciones|que,? ?\n|el congreso de colombia|decreta|resuelve)/i

const numeroLimpio = (n: string): string => n.replace(/\.$/, '').replace(/^0+(?=\d)/, '')

/**
 * Posiciones donde empieza un artículo propio de la norma. Un encabezado que una
 * ley modificatoria transcribe («…quedará así: Artículo 217.») no abre artículo:
 * es parte del que lo anuncia, con la misma regla de `parse/articulos.ts`.
 * O(n) sobre el texto: un solo recorrido de la expresión regular.
 */
function iniciosDeArticulo(texto: string): Array<{ pos: number; numero: string }> {
  const inicios: Array<{ pos: number; numero: string }> = []
  let anunciados = new Set<string>()
  for (const m of texto.matchAll(RE_ENCABEZADO)) {
    const pos = m.index + (m[0].startsWith('\n') ? 1 : 0)
    const numero = numeroLimpio(m[1]!)
    const previo = texto.slice(Math.max(inicios.at(-1)?.pos ?? 0, pos - 300), pos)
    if (abreBloqueCitado(previo)) {
      for (const n of articulosAnunciados(previo)) anunciados.add(numeroLimpio(n))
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

const parrafos = (texto: string): Bloque[] =>
  texto
    .split(/\n\s*\n/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t, i) => ({ rotulo: `Párrafo ${i + 1}`, texto: t }))

/** Parte el texto plano de una norma. Sin artículos reconocibles, el cuerpo va por párrafos. */
export function segmentar(texto: string): Documento {
  const inicios = iniciosDeArticulo(texto)
  if (!inicios.length) {
    const { epigrafe } = partirCabeza(texto.slice(0, 2000))
    return { epigrafe, considerandos: '', bloques: parrafos(texto) }
  }
  const bloques = inicios.map(({ pos, numero }, i) => ({
    rotulo: `Artículo ${numero}`,
    texto: texto.slice(pos, inicios[i + 1]?.pos ?? texto.length).trim(),
  }))
  return { ...partirCabeza(texto.slice(0, inicios[0]!.pos)), bloques }
}

/**
 * Bloques enteros desde `desde` hasta alcanzar `limite` caracteres. El último
 * bloque entra completo aunque pase el límite: un artículo a medias se lee como
 * si dijera algo que no dice. Siempre devuelve al menos un bloque si queda alguno.
 */
export function paginar(bloques: ReadonlyArray<Bloque>, desde: number, limite: number): Pagina {
  const elegidos: Bloque[] = []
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

/** Los bloques que contienen TODAS las palabras del término, sin importar tildes ni mayúsculas. */
export function buscarBloques(bloques: ReadonlyArray<Bloque>, termino: string): Bloque[] {
  const palabras = normalizar(termino).split(/\s+/).filter(Boolean)
  if (!palabras.length) return []
  return bloques.filter((b) => {
    const t = normalizar(b.texto)
    return palabras.every((p) => t.includes(p))
  })
}

/** El artículo pedido por número («5», «2.2.1.3.1», «771-5»), o null si la norma no lo tiene. */
export function articuloPorNumero(bloques: ReadonlyArray<Bloque>, numero: string): Bloque | null {
  const buscado = `Artículo ${numeroLimpio(numero.replace(/[^\d.\-A-Za-z]/g, ''))}`
  return bloques.find((b) => b.rotulo === buscado) ?? null
}
