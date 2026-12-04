import { CanarioError } from '../../nucleo/parse/errores.ts'
import { BASE_GESTOR } from '../../nucleo/parse/gestor.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'
import { traer } from './portal.ts'

export type DocumentoTematico = {
  readonly tema: string
  readonly subtema: string
  readonly titulo: string
  readonly id: string
  readonly url: string
}

export type Tematica = {
  /** Temas y subtemas que anuncia el portal, tengan normas o no. */
  readonly declarados: number
  readonly normas: ReadonlyArray<DocumentoTematico>
  readonly jurisprudencia: number
  readonly conceptos: number
}

// Medido el 2026-12-04: cada documento del fragmento es una llamada
// info_restrictor(tema, subtema, título, temsubid, normaid) en el onclick de un enlace. La tabla tiene
// cuatro columnas (Tema, Normas, Jurisprudencia, Conceptos); las celdas sin documentos no traen llamada.
const FILA = /info_restrictor\('([^']*)','([^']*)','([^']*)',\d+,(\d+)\)/g
const TEMAS = /temas y subtemas encontrados:\s*(\d+)/i
const THEAD = /<thead\b[^>]*>([\s\S]*?)<\/thead>/i
const TH = /<th\b[^>]*>([\s\S]*?)<\/th>/g
const TR = /<tr\b[^>]*>([\s\S]*?)<\/tr>/g
const TD = /<td\b[^>]*>([\s\S]*?)<\/td>/g

// El fragmento llega en UTF-8 con los acentos crudos; las entidades aparecen cuando el título trae
// caracteres que romperían el atributo.
const ENTIDADES: Readonly<Record<string, string>> = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  Aacute: 'Á',
  Eacute: 'É',
  Iacute: 'Í',
  Oacute: 'Ó',
  Uacute: 'Ú',
  Ntilde: 'Ñ',
}

function decodificar(texto: string): string {
  return texto.replace(/&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);/g, (entidad: string, cuerpo: string) => {
    if (!cuerpo.startsWith('#')) return ENTIDADES[cuerpo] ?? entidad
    const hex = cuerpo[1] === 'x' || cuerpo[1] === 'X'
    const codigo = Number.parseInt(cuerpo.slice(hex ? 2 : 1), hex ? 16 : 10)
    return Number.isInteger(codigo) && codigo >= 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : entidad
  })
}

const limpiar = (texto: string): string => decodificar(texto).replace(/\s+/g, ' ').trim()

type Columnas = {
  readonly normas: number
  readonly jurisprudencia: number
  readonly conceptos: number
}

function columnasDe(html: string): Columnas {
  const thead = THEAD.exec(html)?.[1] ?? ''
  const rotulos = [...thead.matchAll(TH)].map((m) => sinTildes(limpiar(m[1] ?? '')).toLowerCase())
  const normas = rotulos.indexOf('normas')
  const jurisprudencia = rotulos.indexOf('jurisprudencia')
  const conceptos = rotulos.indexOf('conceptos')
  if (normas < 0 || jurisprudencia < 0 || conceptos < 0) {
    throw new CanarioError('la tabla de la consulta temática no trae las columnas Tema, Normas, Jurisprudencia y Conceptos')
  }
  return { normas, jurisprudencia, conceptos }
}

function documentosDe(celda: string): DocumentoTematico[] {
  return [...celda.matchAll(FILA)].map((fila) => {
    const [, tema = '', subtema = '', titulo = '', id = ''] = fila
    return {
      tema: limpiar(tema),
      subtema: limpiar(subtema),
      titulo: limpiar(titulo),
      id,
      url: `${BASE_GESTOR}/norma.php?i=${id}`,
    }
  })
}

function parseTematica(html: string): Tematica {
  const declarados = Number(TEMAS.exec(html)?.[1])
  if (!Number.isInteger(declarados)) {
    throw new CanarioError('no aparece "Número de temas y subtemas encontrados" en la consulta temática')
  }
  if (declarados === 0) return { declarados, normas: [], jurisprudencia: 0, conceptos: 0 }
  const columnas = columnasDe(html)
  const ultima = Math.max(columnas.normas, columnas.jurisprudencia, columnas.conceptos)
  const normas: DocumentoTematico[] = []
  const vistos = new Set<string>()
  const jurisprudencia = new Set<string>()
  const conceptos = new Set<string>()
  let filas = 0
  for (const fila of html.matchAll(TR)) {
    const celdas = [...(fila[1] ?? '').matchAll(TD)].map((celda) => celda[1] ?? '')
    if (celdas.length <= ultima) continue
    filas++
    for (const d of documentosDe(celdas[columnas.normas] ?? '')) {
      const clave = `${d.tema}\u0000${d.subtema}\u0000${d.id}`
      if (vistos.has(clave)) continue
      vistos.add(clave)
      normas.push(d)
    }
    for (const d of documentosDe(celdas[columnas.jurisprudencia] ?? '')) jurisprudencia.add(d.id)
    for (const d of documentosDe(celdas[columnas.conceptos] ?? '')) conceptos.add(d.id)
  }
  if (!filas) throw new CanarioError(`la consulta temática anuncia ${declarados} temas y subtemas pero ninguna fila de resultados`)
  if (!normas.length && !jurisprudencia.size && !conceptos.size) {
    throw new CanarioError(`la consulta temática anuncia ${declarados} temas y subtemas pero ninguna fila con id de documento`)
  }
  return { declarados, normas, jurisprudencia: jurisprudencia.size, conceptos: conceptos.size }
}

export async function tematica(texto: string): Promise<Tematica> {
  const consulta = new URLSearchParams({ texto }).toString()
  return parseTematica(await traer(`${BASE_GESTOR}/consulta-tematica.php?${consulta}`))
}
