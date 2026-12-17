/** Adaptador de normativa del Ministerio de Vivienda, Ciudad y Territorio (Drupal Views). */
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../adaptador.ts'
import { deListado, porAnio, type Pagina } from '../listado.ts'

const BASE = 'https://www.minvivienda.gov.co'
const PORTAL = `${BASE}/normativa`

function tipoPortal(tipo: string | undefined): string | undefined {
  if (!tipo) return undefined
  const t = sinTildes(tipo).trim().toLowerCase()
  const mapa: Record<string, string> = {
    ley: 'Ley',
    decreto: 'Decreto',
    resolucion: 'Resolución',
    circular: 'Circular',
    conpes: 'CONPES',
    auto: 'Auto',
    acuerdo: 'Acuerdo',
  }
  return mapa[t]
}

function extraerMinvivienda(p: Pagina): ActoSectorial[] {
  if (!p.$('#views-exposed-form-normativa-block-1, form[action^="/normativa"]').length) {
    throw new CanarioError('la página de normativa de MinVivienda ya no trae su formulario de búsqueda')
  }
  const filas = p.$('.views-row')
  const items: ActoSectorial[] = []
  filas.each((_, el) => {
    const $f = p.$(el)
    const titulo = colapsarEspacios($f.find('.listing-title').text())
    const pdfHref = $f.find('a[href$=".pdf"], a[href*="/sites/default/files/"]').first().attr('href')?.trim() ?? ''
    const fichaHref = $f.find('.listing-title a').first().attr('href')?.trim() ?? ''
    const href = pdfHref || fichaHref
    if (!titulo || !href) return

    // El portal escribe «Resolución 1049 - 2026» y también «Resolución 1045 de 2026» (medido el 2026-12-16).
    const m = titulo.match(/^([A-Za-zÁÉÍÓÚáéíóúñÑ]+)\s+(\d[\w]*)\s*(?:-|de)\s*(\d{4})/i)
    const fechaTxt = colapsarEspacios($f.find('.views-field-field-legal-regulation-date .field-content').text())
    const fechaIso = fechaTxt.match(/(\d{2})\/(\d{2})\/(\d{4})/)
    const fecha = fechaIso ? `${fechaIso[3]}-${fechaIso[2]}-${fechaIso[1]}` : ''
    const anio = m?.[3] ?? fecha.slice(0, 4)
    const resumen = colapsarEspacios($f.find('.views-field-field-summary').text())
    const dependencia = colapsarEspacios($f.find('.views-field-field-topic').text())

    items.push({
      tipo: m?.[1] ?? 'Norma',
      numero: m?.[2] ?? '',
      anio,
      fecha: fecha || anio,
      epigrafe: [resumen || titulo, dependencia ? `[${dependencia}]` : ''].filter(Boolean).join(' '),
      url: new URL(href, BASE).toString(),
    })
  })
  return items
}

export const minvivienda = deListado({
  id: 'minvivienda',
  nombre: 'Ministerio de Vivienda, Ciudad y Territorio',
  sector: 'vivienda, ordenamiento territorial, urbanismo, construcción y saneamiento básico',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Ley', 'Decreto', 'Resolución', 'Circular', 'CONPES', 'Auto', 'Acuerdo'],
  areas: ['Derecho Urbanístico', 'Derecho Inmobiliario', 'Derecho de la Construcción'],
  cobertura:
    'Consulta el repositorio público de normativa del Ministerio de Vivienda, Ciudad y Territorio ' +
    '(leyes, decretos, resoluciones, circulares de Fonvivienda y MinVivienda, CONPES, autos y acuerdos).',
  limitaciones:
    'Cada consulta lee la página de resultados del portal (20 filas) y filtra el año en local sobre esa página; ' +
    'cuando la fila enlaza PDF en /sites/default/files/ extrae el texto del PDF (o entrega imágenes si es escaneo) ' +
    'y en otro caso lee la ficha HTML. No publica estado de vigencia.',
  advertencia:
    'Cubre la primera página de resultados de normativa de MinVivienda; filtra año en local y no afirma vigencia.',
  canario: 'institucion="minvivienda", palabras="urbanismo", limite=3',
  paginas: (o) => {
    const q = new URLSearchParams()
    if (o.texto?.trim()) q.set('search_api_fulltext', o.texto.trim())
    const tp = tipoPortal(o.tipo)
    if (tp) q.set('tipo', tp)
    const qs = q.toString()
    return [{ url: qs ? `${PORTAL}?${qs}` : PORTAL }]
  },
  leer: extraerMinvivienda,
  filtrar: (xs, o) => porAnio(xs, o.anio),
  recorte: 'local',
  aviso: 'limite',
})
