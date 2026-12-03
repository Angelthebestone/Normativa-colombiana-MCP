/**
 * Víctimas: la biblioteca de documentos de la Unidad para las Víctimas es
 * WordPress + Elementor con las trece pestañas en una sola respuesta.
 */
import type * as cheerio from 'cheerio/slim'
import type { AnyNode } from 'domhandler'

import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../../sectorial.ts'
import { deListado, porTexto, recorteDe, type Pagina } from '../listado.ts'

// --- Unidad para las Víctimas (WordPress + Elementor) -----------------------

const VICTIMAS = 'https://www.unidadvictimas.gov.co'
const RUTA_VICTIMAS = '/documentos_bibliotec/'

/** El slug de la taxonomía en la clase del item («categoria_biblioteca-informes»). */
const slugDe = (nodo: cheerio.Cheerio<AnyNode>): string =>
  (nodo.attr('class') ?? '').match(/categoria_biblioteca-([\w-]+)/)?.[1] ?? ''

function leerItemVictimas($n: cheerio.Cheerio<AnyNode>): ActoSectorial | null {
  const href = $n.find('a[href*="/documentos_bibliotec/"]').first().attr('href') ?? ''
  if (!href) return null
  const titulo = colapsarEspacios($n.find('h2.elementor-heading-title').first().text()) || colapsarEspacios($n.find('h1').first().text())
  if (!titulo) return null
  // El texto del `p` puede venir vacío o compuesto («Informes, Resoluciones»);
  // la clase de la taxonomía es la señal fiable y también el `tipo`.
  const categoria = colapsarEspacios($n.find('p.elementor-heading-title').first().text())
  const fecha = colapsarEspacios($n.find('time').first().text())
  return {
    tipo: categoria || 'Documento',
    numero: titulo.match(/(?:resoluci[oó]n|decreto|ley|circular)\s*(?:n[°o]?\.?|no\.?)?\s*([\d]{2,8})/i)?.[1] ?? '',
    anio: fecha.match(/\b(19|20)\d{2}\b/)?.[0] ?? '',
    fecha,
    epigrafe: titulo,
    url: href.startsWith('http') ? href : new URL(href, VICTIMAS).toString(),
  }
}

/** Categorías de los documentos que se pudieron leer en esta página, por el slug de su taxonomía. */
function categoriasDe(p: Pagina | undefined): string[] {
  if (!p) return []
  const slugs = p
    .$('.e-loop-item')
    .map((_, it) => (leerItemVictimas(p.$(it)) ? slugDe(p.$(it)) : ''))
    .get()
  return [...new Set(slugs.filter(Boolean))].sort()
}

export const unidadvictimas = deListado({
  id: 'unidadvictimas',
  nombre: 'Unidad para las Víctimas',
  sector: 'víctimas, reparación integral y atención humanitaria',
  portal: `${VICTIMAS}${RUTA_VICTIMAS}`,
  tiposDocumento: ['Informes', 'Planeación', 'Presupuesto', 'Documento'],
  advertencia:
    'Cubre la biblioteca de documentos de la Unidad para las Víctimas (informes, planeación, presupuesto y ' +
    'otros documentos institucionales). No es normativa en sentido estricto: son documentos de gestión, no ' +
    'actos con fuerza normativa, y no se publica vigencia. El enlace de cada resultado lleva a la página del ' +
    'documento, donde está el archivo (PDF la mayoría); este adaptador no lee el texto del archivo. La ' +
    'búsqueda por texto filtra sobre el título y la categoría del documento.',
  paginas: (o) => {
    const { pagina } = recorteDe(o)
    // WordPress pagina desde /page/2/; la página 1 no lleva sufijo.
    return [{ url: `${VICTIMAS}${RUTA_VICTIMAS}${pagina > 1 ? `page/${pagina}/` : ''}`, timeout: 60_000 }]
  },
  leer: (p, o) => {
    const nodos = p.$('.e-loop-item')
    if (!nodos.length) throw new CanarioError('no se encontró el listado de documentos (e-loop-item)')
    const leidos = nodos
      .map((_, it) => {
        const $it = p.$(it)
        const acto = leerItemVictimas($it)
        return acto ? { acto, slug: slugDe($it) } : null
      })
      .get()
      .filter((x): x is { acto: ActoSectorial; slug: string } => x !== null)
    if (!leidos.length) throw new CanarioError('el listado no trajo ninguna fila con enlace')
    if (!categoriasDe(p).length) throw new CanarioError('no se encontró la taxonomía categoria_biblioteca en los items')

    const categoria = o.categoria?.trim()
    if (!categoria) return leidos.map((x) => x.acto)
    const agujaCategoria = sinTildes(categoria).toLowerCase()
    return leidos
      .filter((x) => {
        // La clase de la taxonomía es la señal canónica; el texto del `p` es
        // el respaldo cuando el slug no coincide («Infografías»).
        const enClase = Boolean(x.slug) && (x.slug.includes(agujaCategoria) || agujaCategoria.includes(x.slug))
        return enClase || sinTildes(x.acto.tipo).toLowerCase().includes(agujaCategoria)
      })
      .map((x) => x.acto)
  },
  filtrar: (xs, o) => porTexto(xs, o.texto, (a) => `${a.tipo} ${a.anio} ${a.fecha} ${a.epigrafe}`),
  aviso: 'pagina',
  nota: ({ paginas }, o) => {
    const categoria = o.categoria?.trim()
    if (!categoria) return undefined
    const disponibles = categoriasDe(paginas[0]).map((c) => `"${c}"`).join(', ')
    return (
      `Categoría consultada: «${categoria}». El portal no tiene endpoint por categoría; el filtro se aplicó ` +
      `sobre los items de la página. Categorías disponibles en esta página: ${disponibles}.`
    )
  },
})
