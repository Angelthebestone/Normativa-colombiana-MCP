/**
 * Tierras: la ANT publica toda su normativa en una vista de Drupal 10 con
 * filtros por tipo y título.
 */
import type * as cheerio from 'cheerio/slim'
import type { AnyNode } from 'domhandler'

import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../../sectorial.ts'
import { deListado, recorteDe } from '../listado.ts'

// --- ANT (Drupal 10) --------------------------------------------------------

const ANT = 'https://www.ant.gov.co'

/** De «Resolución No. 202610300548606 con Fecha 2026-08-01» saca tipo, número y fecha. */
function tituloAnt(titulo: string): { tipo: string; numero: string; fecha: string } {
  const tipo = titulo.match(/^\s*([A-ZÁÉÍÓÚÑ][A-Za-záéíóúñ]*(?:\s+[A-ZÁÉÍÓÚÑ][A-Za-záéíóúñ]*)*?)\s*(?:No\.?|N°\.?)?\s*\d/)?.[1]?.trim() ?? 'Resolución'
  return {
    tipo,
    numero: titulo.match(/(?:No\.?|N°\.?)?\s*([\d]{6,})\b/)?.[1] ?? '',
    fecha: titulo.match(/\b(19|20)\d{2}-\d{2}-\d{2}\b/)?.[0] ?? '',
  }
}

function articuloAnt($: cheerio.CheerioAPI, nodo: cheerio.Cheerio<AnyNode>): ActoSectorial | null {
  const $n = $(nodo)
  const titulo = colapsarEspacios($n.find('h2 span').first().text())
  if (!titulo) return null
  const { tipo, numero, fecha } = tituloAnt(titulo)
  // El objeto («Por la cual…») es el div que sigue al h2; se descartan el título
  // repetido y los bloques de archivo («Descargar (389.66 KB)»).
  const objeto = $n
    .find('div')
    .map((_, d) => colapsarEspacios($(d).text()))
    .get()
    .find((t) => t && !t.includes(titulo.slice(0, 20)) && !/descargar|file-size|\.pdf|\.doc/i.test(t) && t.length > 20)
  const epigrafe = colapsarEspacios(objeto ?? titulo.match(/^[^ ]+ ?- ?(.+)$/)?.[1] ?? '')
  const expedicion = colapsarEspacios($n.find('p.publicacion-info').text()).replace(/^Fecha de expedición\s*/i, '')
  const href = $n.find('a[href$=".pdf"], a[href*=".pdf?"]').first().attr('href') ?? ''
  if (!href) return null
  return {
    tipo,
    numero,
    anio: fecha.slice(0, 4) || expedicion.match(/\b(19|20)\d{2}\b/)?.[0] || '',
    fecha: fecha || expedicion,
    epigrafe,
    url: href.startsWith('http') ? href : new URL(href, ANT).toString(),
  }
}

export const ant = deListado({
  id: 'ant',
  nombre: 'Agencia Nacional de Tierras',
  sector: 'tierras, reforma agraria y ordenamiento territorial',
  portal: `${ANT}/normativa`,
  tiposDocumento: ['Resolución', 'Decreto', 'Ley', 'Circular', 'Concepto', 'Sentencia', 'Directiva', 'Manual'],
  advertencia:
    'Cubre la normativa que la ANT publica en su sección de normativa (resoluciones ANT, decretos, leyes, ' +
    'circulares, conceptos, sentencias, directivas y manuales relacionados con tierras). Los enlaces son PDF: ' +
    'este adaptador no lee el texto del documento. La búsqueda por texto filtra sobre el título del acto en el ' +
    'portal, no sobre su contenido. No publica vigencia.',
  paginas: (o) => {
    const { pagina } = recorteDe(o)
    const params = new URLSearchParams()
    if (o.texto?.trim()) params.set('title', o.texto.trim())
    if (pagina > 1) params.set('page', String(pagina - 1))
    const qs = params.toString()
    return [{ url: `${ANT}/normativa${qs ? `?${qs}` : ''}`, timeout: 90_000 }]
  },
  leer: (p, o) => {
    const articulos = p.$('article.pxc-norma')
    // Con filtro, la página sin filas es un vacío legítimo; sin filtro, es que
    // el listado dejó de estar donde estaba.
    if (!articulos.length) {
      if (o.texto?.trim()) return []
      throw new CanarioError('no se encontró el listado de normativa (article.pxc-norma)')
    }
    const items = articulos
      .map((_, a) => articuloAnt(p.$, p.$(a)))
      .get()
      .filter((x): x is ActoSectorial => x !== null)
    if (!items.length) throw new CanarioError('el listado de la ANT no trajo ninguna fila con enlace')
    return items
  },
  // El portal filtra por título y no por año: repetir el filtro aquí sería otro criterio.
  filtrar: (xs) => xs,
  aviso: 'pagina',
})
