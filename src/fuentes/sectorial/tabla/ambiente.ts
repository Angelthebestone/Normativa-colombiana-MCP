import type * as cheerio from 'cheerio/slim'
import type { AnyNode } from 'domhandler'

import { primerAnio } from '../../../nucleo/fecha.ts'
import { identidadDeTitulo, normalizarNumero } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import { advertenciaPortalRoto } from '../../../nucleo/respuesta/portal_roto.ts'
import type { ActoSectorial } from '../adaptador.ts'
import { deListado, porAnio, porTexto, todosLosCampos, type Pagina, type Pedido } from '../listado.ts'


const PARQUES = 'https://www.parquesnacionales.gov.co'
const URL_NORMATIVAS = `${PARQUES}/normativas/`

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

function contenedores($: cheerio.CheerioAPI, $panel: cheerio.Cheerio<AnyNode>) {
  const filas = $panel.find('table tr').filter((_, tr) => $(tr).find('a[href]:not([href^="#"])').length > 0)
  if (filas.length) return filas
  return $panel.find('.box-docgd').filter((_, div) => $(div).find('a.documento-normativa[href]').length > 0)
}

function extraerParques($unidad: cheerio.Cheerio<AnyNode>, tipo: string): ActoSectorial | null {
  // Va primero: el ícono que lo precede trae un href relativo incompleto.
  const $a = $unidad.find('a.documento-normativa[href]').first().length
    ? $unidad.find('a.documento-normativa[href]').first()
    : $unidad.find('a[href]:not([href^="#"])').first()
  if (!$a.length) return null
  const titulo = colapsarEspacios($a.text()) || colapsarEspacios($a.attr('title') ?? '')
  if (!titulo) return null
  const href = $a.attr('href') ?? ''
  const textoCompleto = colapsarEspacios($unidad.text())
  const anios = titulo.match(/\b(?:19|20)\d{2}\b/g) ?? textoCompleto.match(/\b(?:19|20)\d{2}\b/g)
  const resto = colapsarEspacios(textoCompleto.replace(titulo, ''))
  const url = href ? new URL(href, PARQUES).toString() : URL_NORMATIVAS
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

const MINAMBIENTE = 'https://www.minambiente.gov.co'
const PAGINAS_MADS: ReadonlyArray<Pedido> = [
  { url: `${MINAMBIENTE}/normativa/resoluciones/`, tipo: 'Resolución' },
  { url: `${MINAMBIENTE}/normativa/decretos/`, tipo: 'Decreto' },
  { url: `${MINAMBIENTE}/normativa/circulares/`, tipo: 'Circular' },
  { url: `${MINAMBIENTE}/normativa/leyes/`, tipo: 'Ley' },
]

function paginasMads(tipo: string | undefined): ReadonlyArray<Pedido> {
  if (!tipo) return PAGINAS_MADS
  const t = sinTildes(tipo).trim().toLowerCase()
  if (t.startsWith('resolucion')) return [PAGINAS_MADS[0]!]
  if (t.startsWith('decreto')) return [PAGINAS_MADS[1]!]
  if (t.startsWith('circular')) return [PAGINAS_MADS[2]!]
  if (t.startsWith('ley')) return [PAGINAS_MADS[3]!]
  return PAGINAS_MADS
}

const RE_MADS = /^(resoluci[oó]n|decreto|circular|ley)\s+(?:n(?:o|°|º)?\.?\s*)?(\d+(?:[-_]\d+)?)\b/i

function extraerMinambiente(p: Pagina): ActoSectorial[] {
  const enlaces = p.$('a.url-archivo[href]')
  if (!enlaces.length) {
    throw new CanarioError(`la página de MinAmbiente (${p.url}) ya no contiene enlaces a.url-archivo`)
  }
  const vistos = new Set<string>()
  const items: ActoSectorial[] = []
  enlaces.each((_, el) => {
    const $a = p.$(el)
    const href = $a.attr('href')?.trim() ?? ''
    if (!href || !/\.pdf$/i.test(href.split('?')[0] ?? '')) return
    const url = new URL(href, MINAMBIENTE).toString()
    if (vistos.has(url)) return
    vistos.add(url)

    const titulo = colapsarEspacios($a.attr('title') ?? $a.attr('aria-label') ?? $a.text())
    const epigrafe = colapsarEspacios($a.closest('.row').text()) || titulo
    if (!epigrafe) return

    const id = identidadDeTitulo(titulo || epigrafe)
    const m = RE_MADS.exec(titulo || epigrafe)
    const anio = id?.anio ?? primerAnio(titulo) ?? primerAnio(epigrafe)
    items.push({
      tipo: p.tipo || id?.tipo || 'Norma',
      numero: id?.numero ?? (m?.[2] ? normalizarNumero(m[2]) : ''),
      anio,
      fecha: anio,
      epigrafe,
      url,
    })
  })
  return items
}

export const minambiente = deListado({
  id: 'minambiente',
  nombre: 'Ministerio de Ambiente y Desarrollo Sostenible',
  sector: 'derecho ambiental, licencias, cambio climático y recursos naturales',
  portal: `${MINAMBIENTE}/normativa/`,
  acceso: 'publico',
  tiposDocumento: ['Resolución', 'Decreto', 'Circular', 'Ley'],
  areas: ['Derecho Ambiental'],
  cobertura:
    'Consulta las resoluciones, decretos, circulares y leyes publicados en la sección oficial /normativa/ del ' +
    'Ministerio de Ambiente y Desarrollo Sostenible en PDF.',
  limitaciones:
    'Cubre las colecciones públicas de /normativa/ (resoluciones, decretos, circulares y leyes) en PDF; los anexos ' +
    'empaquetados en .zip y el boletín de conceptos están excluidos y algunos PDF son escaneados (se devuelven como ' +
    'imágenes). No afirma vigencia.',
  advertencia:
    'Cubre las colecciones públicas en PDF de /normativa/ de MinAmbiente (excluye .zip); no afirma vigencia.',
  canario: 'institucion="minambiente", tipo="decreto", anio="2026", limite=3',
  paginas: (o) => paginasMads(o.tipo),
  leer: extraerMinambiente,
  filtrar: (xs, o) => porAnio(porTexto(xs, o.texto, todosLosCampos), o.anio),
  recorte: 'local',
  aviso: 'limite',
})
