/** Adaptador de normatividad penitenciaria del INPEC (Liferay Document Library). */
import { primerAnio } from '../../../nucleo/fecha.ts'
import { identidadDeTitulo, normalizarNumero } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../adaptador.ts'
import { deListado, porAnio, porTexto, todosLosCampos, type Pagina, type Pedido } from '../listado.ts'

const BASE = 'https://www.inpec.gov.co'
const PORTAL = `${BASE}/web/guest/institucion/normativa/resoluciones`
const DIR_RES = `${PORTAL}/-/document_library/juxi/view/141619`
const DIR_RAIZ = `${PORTAL}?p_p_id=com_liferay_document_library_web_portlet_DLPortlet_INSTANCE_juxi&_com_liferay_document_library_web_portlet_DLPortlet_INSTANCE_juxi_delta=60`
const DIR_SALUD = `${BASE}/web/guest/normatividad-salud-penitenciaria`
const DIR_ACUERDOS = `${BASE}/web/guest/institucion/normativa/acuerdos`

const PAGINAS: ReadonlyArray<Pedido> = [
  { url: DIR_RES, tipo: 'Resolución' },
  { url: DIR_RAIZ, tipo: 'Resolución' },
  { url: DIR_SALUD },
  { url: DIR_ACUERDOS, tipo: 'Acuerdo' },
]

function paginasPara(tipo: string | undefined): ReadonlyArray<Pedido> {
  if (!tipo) return PAGINAS
  const t = sinTildes(tipo).trim().toLowerCase()
  if (t.startsWith('acuerdo')) return [PAGINAS[3]!]
  if (t.startsWith('decreto') || t.startsWith('ley')) return [PAGINAS[2]!]
  if (t.startsWith('resolucion')) return [PAGINAS[0]!, PAGINAS[1]!, PAGINAS[2]!]
  return PAGINAS
}

function tipoDeTexto(limpio: string, porDefecto: string): string {
  const s = sinTildes(limpio).toLowerCase()
  if (/^(?:resolucion|resol\b|r0+\d)/i.test(s)) return 'Resolución'
  if (/^decreto\b/i.test(s)) return 'Decreto'
  if (/^ley\b/i.test(s)) return 'Ley'
  if (/^acuerdo\b/i.test(s)) return 'Acuerdo'
  if (/^protocolo\b/i.test(s)) return 'Protocolo'
  return porDefecto || 'Norma'
}

function anioDeTexto(crudo: string, limpio: string): string {
  const directo = primerAnio(limpio)
  if (directo) return directo
  const ddmmyyyy = /\b\d{4}((?:19|20)\d{2})\b/.exec(crudo)
  if (ddmmyyyy) return ddmmyyyy[1]!
  const mesYY = /\b\d{1,2}(?:ENE|FEB|MAR|ABR|MAY|JUN|JUL|AGO|SEP|OCT|NOV|DIC)(\d{2})\b/i.exec(crudo)
  return mesYY ? `20${mesYY[1]!}` : ''
}

function numeroDeTexto(limpio: string): string {
  const m = /^(?:resoluci[oó]n|resol|decreto|ley|acuerdo|r)\s*(?:no\.?\s*)?0*(\d+)\b/i.exec(limpio)
  return m ? normalizarNumero(m[1]!) : ''
}

function extraerInpec(p: Pagina): ActoSectorial[] {
  const enlaces = p.$('a[href*="view_file/"], a[href*="/documents/d/"]')
  if (!enlaces.length && p.url !== DIR_ACUERDOS) {
    throw new CanarioError(`la página del INPEC (${p.url}) ya no contiene enlaces de documentos Liferay`)
  }
  const vistos = new Set<string>()
  const items: ActoSectorial[] = []
  enlaces.each((_, el) => {
    const $a = p.$(el)
    const crudo = colapsarEspacios($a.text())
    const href = ($a.attr('href') ?? '').split('?')[0]?.trim() ?? ''
    if (!crudo || !href || /normograma|folleto|logo/i.test(crudo)) return
    const url = new URL(href, BASE).toString()
    if (vistos.has(url)) return
    vistos.add(url)

    const limpio = colapsarEspacios(crudo.replace(/_/g, ' '))
    const id = identidadDeTitulo(limpio)
    const anio = id?.anio ?? anioDeTexto(crudo, limpio)
    items.push({
      tipo: tipoDeTexto(limpio, p.tipo),
      numero: id?.numero ?? numeroDeTexto(limpio),
      anio,
      fecha: anio,
      epigrafe: limpio,
      url,
    })
  })
  return items
}

export const inpec = deListado({
  id: 'inpec',
  nombre: 'Instituto Nacional Penitenciario y Carcelario (INPEC)',
  sector: 'derecho penitenciario y carcelario, ejecución de penas y salud penitenciaria',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Resolución', 'Decreto', 'Ley', 'Acuerdo', 'Protocolo'],
  areas: ['Derecho Penitenciario y Carcelario'],
  cobertura:
    'Consulta las resoluciones administrativas y actos de ejecución penitenciaria, el repositorio de salud penitenciaria ' +
    '(leyes, decretos y protocolos) y acuerdos del INPEC en su biblioteca Liferay.',
  limitaciones:
    'Cubre únicamente las colecciones públicas activas en el portal Liferay del INPEC (Actos Administrativos, Resoluciones ' +
    'destacadas, Salud Penitenciaria y Acuerdos); varios PDF son escaneados (se entregan como imágenes). No afirma vigencia.',
  advertencia:
    'Cubre colecciones públicas de resoluciones, acuerdos y salud penitenciaria del INPEC (algunos PDF escaneados); no afirma vigencia.',
  canario: 'institucion="inpec", palabras="penitenciaria", limite=3',
  paginas: (o) => paginasPara(o.tipo),
  leer: extraerInpec,
  filtrar: (xs, o) => porAnio(porTexto(xs, o.texto, todosLosCampos), o.anio),
  recorte: 'local',
  aviso: 'limite',
})
