/** Adaptador de resoluciones, circulares y directivas de la Dirección Nacional de Derecho de Autor (DNDA). */
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../adaptador.ts'
import { deListado, porAnio, porTexto, todosLosCampos, type Pagina, type Pedido } from '../listado.ts'

const BASE = 'https://www.derechodeautor.gov.co'
const PORTAL = `${BASE}/es/normatividad-y-jurisprudencia`
const URL_RESOLUCIONES = `${BASE}/es/resoluciones`
const URL_CIRCULARES = `${BASE}/es/circulares-0`
const URL_DIRECTIVAS = `${BASE}/es/normatividad-y-jurisprudencia/directivas/directivas`

function paginasPara(tipo: string | undefined): ReadonlyArray<Pedido> {
  if (!tipo) {
    return [
      { url: URL_RESOLUCIONES, tipo: 'Resolución' },
      { url: URL_CIRCULARES, tipo: 'Circular' },
    ]
  }
  const t = sinTildes(tipo).trim().toLowerCase()
  if (t.startsWith('circular')) return [{ url: URL_CIRCULARES, tipo: 'Circular' }]
  if (t.startsWith('directiva')) return [{ url: URL_DIRECTIVAS, tipo: 'Directiva' }]
  if (t.startsWith('resolucion')) return [{ url: URL_RESOLUCIONES, tipo: 'Resolución' }]
  return [
    { url: URL_RESOLUCIONES, tipo: 'Resolución' },
    { url: URL_CIRCULARES, tipo: 'Circular' },
  ]
}

function extraerDnda(p: Pagina): ActoSectorial[] {
  const enlaces = p.$('a[href*="/sites/default/files/"][href$=".pdf"], a[href$=".pdf"]')
  if (!enlaces.length) {
    throw new CanarioError(`la página de la DNDA (${p.url}) ya no contiene enlaces PDF`)
  }
  const vistos = new Set<string>()
  const items: ActoSectorial[] = []
  enlaces.each((_, el) => {
    const $a = p.$(el)
    const href = $a.attr('href')?.trim() ?? ''
    if (!href) return
    const url = new URL(href, BASE).toString()
    if (vistos.has(url)) return
    vistos.add(url)

    const textoLink = colapsarEspacios($a.text())
    const wrap = colapsarEspacios($a.closest('.views-row, li, p, tr').text())
    const epigrafe = wrap && wrap.length > textoLink.length ? wrap : textoLink
    if (!epigrafe) return

    const numMatch = textoLink.match(/(?:No\.?\s*|Resoluci[oó]n\s+|Circular(?:\s+Externa)?\s+(?:No\.?\s*)?|Directiva\s+(?:No\.?\s*)?)(\d[\d-]*)/i)
    const anio = textoLink.match(/\b((?:19|20)\d{2})\b/)?.[1] ?? href.match(/\/((?:19|20)\d{2})-\d{2}\//)?.[1] ?? ''
    items.push({
      tipo: p.tipo || 'Norma',
      numero: numMatch?.[1] ?? '',
      anio,
      fecha: anio,
      epigrafe,
      url,
    })
  })
  return items
}

export const dnda = deListado({
  id: 'dnda',
  nombre: 'Dirección Nacional de Derecho de Autor (DNDA)',
  sector: 'derecho de autor, derechos conexos y sociedades de gestión colectiva',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Resolución', 'Circular', 'Directiva'],
  areas: ['Derecho de Autor', 'Derecho de Propiedad Intelectual'],
  cobertura:
    'Consulta las resoluciones (~56 PDF), circulares (~35 PDF) y directivas publicadas en la sede electrónica de ' +
    'la Dirección Nacional de Derecho de Autor (DNDA).',
  limitaciones:
    'Busca y filtra por año sobre los títulos y descripciones publicados en esas secciones; no consulta el buscador ' +
    'externo de conceptos web de registroenlinea.gov.co. Varios PDF son escaneados y se devuelven como imágenes; ' +
    'no publica estado de vigencia.',
  advertencia:
    'Cubre resoluciones, circulares y directivas de la DNDA en PDF; no afirma vigencia.',
  canario: 'institucion="dnda", tipo="circular", limite=3',
  paginas: (o) => paginasPara(o.tipo),
  leer: extraerDnda,
  filtrar: (xs, o) => porAnio(porTexto(xs, o.texto, todosLosCampos), o.anio),
  recorte: 'local',
  aviso: 'limite',
})
