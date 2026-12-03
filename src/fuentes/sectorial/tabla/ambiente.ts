/**
 * Ambiente: la página estática /normativas/ de Parques Nacionales, construida
 * a mano con WPBakery, sin buscador ni paginación en el portal.
 */
import type * as cheerio from 'cheerio/slim'
import type { AnyNode } from 'domhandler'

import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { advertenciaPortalRoto } from '../../../nucleo/portal-roto.ts'
import type { ActoSectorial } from '../../sectorial.ts'
import { deListado, porAnio, porTexto } from '../listado.ts'

// --- Parques Nacionales (WPBakery) ------------------------------------------

const PARQUES = 'https://www.parquesnacionales.gov.co'
const URL_NORMATIVAS = `${PARQUES}/normativas/`

/** Los tres paneles cubiertos, con el id real del `<div id="…">` del acordeón. */
const PANELES: ReadonlyArray<{ id: string; tipo: string }> = [
  { id: 'leyes', tipo: 'Ley' },
  { id: 'decretos', tipo: 'Decreto' },
  { id: 'circulares', tipo: 'Circular' },
]

const RE_FECHA_PUBLICADO = /Publicado:\s*(\d{4}-\d{2}-\d{2})/
const RE_FECHA_CORTA = /\b\d{1,2}\/\d{1,2}\/\d{4}\b/
const RE_FECHA_LARGA = /\b\d{1,2}\s+de\s+[A-Za-zÀ-ÿ]+\s+de\s+\d{4}\b/

const fechaParques = (texto: string): string =>
  RE_FECHA_PUBLICADO.exec(texto)?.[1] ?? RE_FECHA_CORTA.exec(texto)?.[0] ?? RE_FECHA_LARGA.exec(texto)?.[0] ?? ''

/**
 * Cada panel usa una de dos estructuras: una tabla de siempre (Leyes,
 * Circulares) o tarjetas del widget de documentos del tema gov.co (Decretos).
 */
function contenedores($: cheerio.CheerioAPI, $panel: cheerio.Cheerio<AnyNode>) {
  const filas = $panel.find('table tr').filter((_, tr) => $(tr).find('a[href]:not([href^="#"])').length > 0)
  if (filas.length) return filas
  return $panel.find('.box-docgd').filter((_, div) => $(div).find('a.documento-normativa[href]').length > 0)
}

function extraerParques($unidad: cheerio.Cheerio<AnyNode>, tipo: string): ActoSectorial | null {
  // `a.documento-normativa` primero: el ícono `a.url-archivo` que lo precede
  // trae un href relativo incompleto (le falta /wp-content/uploads/).
  const $a = $unidad.find('a.documento-normativa[href]').first().length
    ? $unidad.find('a.documento-normativa[href]').first()
    : $unidad.find('a[href]:not([href^="#"])').first()
  if (!$a.length) return null
  const titulo = colapsarEspacios($a.text()) || colapsarEspacios($a.attr('title') ?? '')
  if (!titulo) return null
  const href = $a.attr('href') ?? ''
  const textoCompleto = colapsarEspacios($unidad.text())
  const anios = titulo.match(/\b(?:19|20)\d{2}\b/g) ?? textoCompleto.match(/\b(?:19|20)\d{2}\b/g)
  // El resto del texto de la fila, sin el título, es lo más parecido a un
  // epígrafe que ofrece esta página.
  const resto = colapsarEspacios(textoCompleto.replace(titulo, ''))
  const url = href ? new URL(href, PARQUES).toString() : URL_NORMATIVAS
  // Caso verificado: la fila «Resolución No. 056» enlaza un auto. La
  // advertencia viaja pegada al epígrafe para que se vea junto al acto.
  const aviso = advertenciaPortalRoto(titulo, url)
  return {
    tipo,
    numero: titulo.match(/(\d[\d.\-/]*)/)?.[1] ?? '',
    anio: anios?.at(-1) ?? '',
    fecha: fechaParques(textoCompleto),
    epigrafe: aviso ? `${resto || titulo} ⚠ ${aviso}` : resto || titulo,
    url,
  }
}

export const parques = deListado({
  id: 'parques',
  nombre: 'Parques Nacionales Naturales de Colombia',
  sector: 'ambiente y áreas protegidas',
  portal: PARQUES,
  tiposDocumento: ['Ley', 'Decreto', 'Circular'],
  advertencia:
    'Cubre solo Leyes, Decretos y Circulares de la página /normativas/. NO cubre el panel de ' +
    '"Resoluciones" de esa misma página: son decisiones individuales de registro de Reservas ' +
    'Naturales de la Sociedad Civil, no regulación general, y se verificó al menos un caso donde el ' +
    'título mostrado no corresponde al archivo enlazado. Tampoco cubre el Normograma en PDF, los ' +
    'Conceptos de la Oficina Jurídica ni las sentencias que enlaza la página. Tampoco hay texto de ' +
    'los actos: son enlaces a PDF. `tipo` es el panel en el que la propia entidad puso el documento, ' +
    'no algo deducido del título: hay al menos un caso comprobado (un archivo llamado ' +
    '"RESOLUCION-HONORARIOS-FIN.pdf") archivado bajo "Decretos". La página es estática y mantenida ' +
    'a mano: no hay buscador ni paginación en el portal — texto, año y página se aplican aquí sobre ' +
    'todo lo que la página trae, y una norma reciente puede no estar si aún no la han añadido.',
  paginas: () => [{ url: URL_NORMATIVAS, timeout: 60_000 }],
  leer: (p) => {
    const items: ActoSectorial[] = []
    for (const { id, tipo } of PANELES) {
      const $panel = p.$(`#${id}`)
      if (!$panel.length) throw new CanarioError(`/normativas/ ya no trae el panel "${id}"`)
      const unidades = contenedores(p.$, $panel)
      if (!unidades.length) throw new CanarioError(`el panel "${id}" de /normativas/ no trae ninguna fila reconocible`)
      unidades.each((_, el) => {
        const acto = extraerParques(p.$(el), tipo)
        if (acto) items.push(acto)
      })
    }
    return items
  },
  filtrar: (xs, o) => porAnio(porTexto(xs, o.texto, (a) => `${a.epigrafe} ${a.tipo} ${a.numero}`), o.anio),
  recorte: 'local',
  nota: () =>
    'Página estática sin buscador propio: el filtro se aplicó aquí sobre todo lo publicado, no hay más páginas que pedir al portal.',
})
