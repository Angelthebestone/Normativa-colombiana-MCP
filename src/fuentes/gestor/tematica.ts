import type * as cheerio from 'cheerio/slim'
import type { AnyNode } from 'domhandler'

import { CanarioError } from '../../nucleo/parse/errores.ts'
import { BASE_GESTOR } from '../../nucleo/parse/gestor.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, sinTildes } from '../../nucleo/parse/texto.ts'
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
const FILA = /info_restrictor\('([^']*)','([^']*)','([^']*)',\d+,(\d+)\)/
const TEMAS = /temas y subtemas encontrados:\s*(\d+)/i

type Columnas = {
  readonly normas: number
  readonly jurisprudencia: number
  readonly conceptos: number
}

function columnasDe($: cheerio.CheerioAPI): Columnas {
  const rotulos = $('thead')
    .first()
    .find('th')
    .map((_, th) => sinTildes(colapsarEspacios($(th).text())).toLowerCase())
    .get()
  const normas = rotulos.indexOf('normas')
  const jurisprudencia = rotulos.indexOf('jurisprudencia')
  const conceptos = rotulos.indexOf('conceptos')
  if (normas < 0 || jurisprudencia < 0 || conceptos < 0) {
    throw new CanarioError('la tabla de la consulta temática no trae las columnas Tema, Normas, Jurisprudencia y Conceptos')
  }
  return { normas, jurisprudencia, conceptos }
}

function documentosDe($: cheerio.CheerioAPI, celda: cheerio.Cheerio<AnyNode>): DocumentoTematico[] {
  const documentos: DocumentoTematico[] = []
  celda.find('a[onclick]').each((_, enlace) => {
    const llamada = FILA.exec($(enlace).attr('onclick') ?? '')
    if (!llamada) return
    const [, tema = '', subtema = '', titulo = '', id = ''] = llamada
    documentos.push({
      tema: colapsarEspacios(tema),
      subtema: colapsarEspacios(subtema),
      titulo: colapsarEspacios(titulo),
      id,
      url: `${BASE_GESTOR}/norma.php?i=${id}`,
    })
  })
  return documentos
}

function parseTematica(html: string): Tematica {
  const $ = cargar(html)
  const declarados = Number(TEMAS.exec($.root().text())?.[1])
  if (!Number.isInteger(declarados)) {
    throw new CanarioError('no aparece "Número de temas y subtemas encontrados" en la consulta temática')
  }
  if (declarados === 0) return { declarados, normas: [], jurisprudencia: 0, conceptos: 0 }
  const columnas = columnasDe($)
  const ultima = Math.max(columnas.normas, columnas.jurisprudencia, columnas.conceptos)
  const normas: DocumentoTematico[] = []
  const vistos = new Set<string>()
  const jurisprudencia = new Set<string>()
  const conceptos = new Set<string>()
  let filas = 0
  $('tr').each((_, fila) => {
    const celdas = $(fila).children('td')
    if (celdas.length <= ultima) return
    filas++
    for (const d of documentosDe($, celdas.eq(columnas.normas))) {
      const clave = `${d.tema}\u0000${d.subtema}\u0000${d.id}`
      if (vistos.has(clave)) continue
      vistos.add(clave)
      normas.push(d)
    }
    for (const d of documentosDe($, celdas.eq(columnas.jurisprudencia))) jurisprudencia.add(d.id)
    for (const d of documentosDe($, celdas.eq(columnas.conceptos))) conceptos.add(d.id)
  })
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
