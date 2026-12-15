/** Adaptador de resoluciones generales y circulares externas de la Supersolidaria. */
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { identidadDeTitulo } from '../../../nucleo/norma/identidad.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../adaptador.ts'
import { deListado, porAnio, porTexto, todosLosCampos, type Pagina, type Pedido } from '../listado.ts'

const BASE = 'https://www.supersolidaria.gov.co'
const PORTAL = `${BASE}/es/content/normativa`
const URL_RESOLUCIONES = `${BASE}/es/content/resoluciones-generales`
const URL_CIRCULARES = `${BASE}/es/content/circulares-externas-por-ano`

function paginasPara(tipo: string | undefined): ReadonlyArray<Pedido> {
  if (!tipo) {
    return [
      { url: URL_RESOLUCIONES, tipo: 'Resolución' },
      { url: URL_CIRCULARES, tipo: 'Circular' },
    ]
  }
  const norm = sinTildes(tipo).trim().toLowerCase()
  if (norm.startsWith('circular')) return [{ url: URL_CIRCULARES, tipo: 'Circular' }]
  if (norm.startsWith('resolucion')) return [{ url: URL_RESOLUCIONES, tipo: 'Resolución' }]
  return [
    { url: URL_RESOLUCIONES, tipo: 'Resolución' },
    { url: URL_CIRCULARES, tipo: 'Circular' },
  ]
}

function extraerSupersolidaria(p: Pagina): ActoSectorial[] {
  const enlaces = p.$('a[href*="/sites/default/files/"][href$=".pdf"]')
  if (!enlaces.length) {
    throw new CanarioError(`la página de Supersolidaria (${p.url}) ya no contiene enlaces PDF en /sites/default/files/`)
  }
  const items: ActoSectorial[] = []
  enlaces.each((_, el) => {
    const $a = p.$(el)
    const href = $a.attr('href')?.trim() ?? ''
    const titulo = colapsarEspacios($a.text())
    if (!href || !titulo) return

    const id = identidadDeTitulo(titulo)
    const fechaArchivo = href.match(/\/((?:19|20)\d{2})(\d{2})(\d{2})_/)
    const fecha = fechaArchivo ? `${fechaArchivo[1]}-${fechaArchivo[2]}-${fechaArchivo[3]}` : ''
    const anio = id?.anio ?? fecha.slice(0, 4)
    const numMatch = titulo.match(/N[°º.]?\s*(\d[\d-]*)|(?:Resoluci[oó]n|Circular(?:\s+Externa)?)\s+(\d[\d-]*)/i)
    const numero = id?.numero ?? numMatch?.[1] ?? numMatch?.[2] ?? ''

    items.push({
      tipo: p.tipo || id?.tipo || 'Norma',
      numero,
      anio,
      fecha: fecha || anio,
      epigrafe: titulo,
      url: new URL(href, BASE).toString(),
    })
  })
  return items
}

export const supersolidaria = deListado({
  id: 'supersolidaria',
  nombre: 'Superintendencia de la Economía Solidaria',
  sector: 'economía solidaria, cooperativas, fondos de empleados y asociaciones mutuales',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Resolución', 'Circular'],
  areas: ['Derecho Cooperativo y de Economía Solidaria'],
  cobertura:
    'Consulta los índices públicos de Resoluciones Generales (~273 PDF) y Circulares Externas (~347 PDF) ' +
    'de la Superintendencia de la Economía Solidaria en su portal oficial.',
  limitaciones:
    'No incluye resoluciones de intervención, la Circular Básica Jurídica/Contable como texto estructurado ni ' +
    'las normas externas enlazadas en el normograma (leyes y decretos están en Gestor/SUIN). Los resultados buscan ' +
    'sobre los títulos y nombres de archivo de los listados; no publica estado de vigencia.',
  advertencia:
    'Cubre resoluciones generales y circulares externas de Supersolidaria en PDF; no afirma vigencia.',
  canario: 'institucion="supersolidaria", tipo="circular", limite=3',
  paginas: (o) => paginasPara(o.tipo),
  leer: extraerSupersolidaria,
  filtrar: (xs, o) => porAnio(porTexto(xs, o.texto, todosLosCampos), o.anio),
  recorte: 'local',
  aviso: 'limite',
})
