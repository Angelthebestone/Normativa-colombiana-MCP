/** Adaptador de normatividad del Consejo Nacional Electoral (CNE) en PhocaDownload. */
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { identidadDeTitulo } from '../../../nucleo/norma/identidad.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../adaptador.ts'
import { deListado, porAnio, porTexto, todosLosCampos, type Pagina, type Pedido } from '../listado.ts'

const BASE = 'https://www.cne.gov.co'
const PORTAL = `${BASE}/la-entidad/normatividad`

const PAGINAS: ReadonlyArray<Pedido> = [
  { url: `${BASE}/acuerdos-cne`, tipo: 'Acuerdo' },
  { url: `${BASE}/component/phocadownload/category/35-circulares`, tipo: 'Circular' },
  { url: `${BASE}/component/phocadownload/category/8-resoluciones`, tipo: 'Resolución' },
  { url: `${BASE}/decretos`, tipo: 'Decreto' },
]

function paginasPara(tipo: string | undefined): ReadonlyArray<Pedido> {
  if (!tipo) return PAGINAS.slice(0, 3)
  const t = sinTildes(tipo).trim().toLowerCase()
  if (t.startsWith('acuerdo')) return [PAGINAS[0]!]
  if (t.startsWith('circular')) return [PAGINAS[1]!]
  if (t.startsWith('resolucion')) return [PAGINAS[2]!]
  if (t.startsWith('decreto')) return [PAGINAS[3]!]
  return PAGINAS.slice(0, 3)
}

function extraerCne(p: Pagina): ActoSectorial[] {
  const enlaces = p.$('a[href*="download="]')
  if (!enlaces.length) {
    throw new CanarioError(`la página del CNE (${p.url}) ya no contiene enlaces de descarga PhocaDownload`)
  }
  const vistos = new Set<string>()
  const items: ActoSectorial[] = []
  enlaces.each((_, el) => {
    const $a = p.$(el)
    const titulo = colapsarEspacios($a.text())
    const href = $a.attr('href')?.trim() ?? ''
    if (!titulo || !href || /^descargar$/i.test(titulo)) return
    const url = new URL(href, BASE).toString()
    if (vistos.has(url)) return
    vistos.add(url)

    const id = identidadDeTitulo(titulo)
    const anio = id?.anio ?? titulo.match(/\b((?:19|20)\d{2})\b/)?.[1] ?? ''
    items.push({
      tipo: p.tipo || id?.tipo || 'Norma',
      numero: id?.numero ?? '',
      anio,
      fecha: anio,
      epigrafe: titulo,
      url,
    })
  })
  return items
}

export const cne = deListado({
  id: 'cne',
  nombre: 'Consejo Nacional Electoral (CNE)',
  sector: 'derecho electoral, partidos políticos, escrutinios y financiación de campañas',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Acuerdo', 'Circular', 'Resolución', 'Decreto'],
  areas: ['Derecho Electoral'],
  cobertura:
    'Consulta los acuerdos, circulares, resoluciones de orden nacional y decretos publicados en las colecciones ' +
    'PhocaDownload del Consejo Nacional Electoral (CNE) en PDF.',
  limitaciones:
    'Las resoluciones CNE recientes de 2024 alojadas en SharePoint externo no se incluyen aquí (solo las colecciones ' +
    'directas del portal). Varios PDF son escaneados y se devuelven como imágenes; no publica estado de vigencia.',
  advertencia:
    'Cubre colecciones PhocaDownload del CNE en PDF; no incluye enlaces externos de SharePoint ni afirma vigencia.',
  canario: 'institucion="cne", tipo="acuerdo", palabras="elecciones", limite=3',
  paginas: (o) => paginasPara(o.tipo),
  leer: extraerCne,
  filtrar: (xs, o) => porAnio(porTexto(xs, o.texto, todosLosCampos), o.anio),
  recorte: 'local',
  aviso: 'limite',
})
