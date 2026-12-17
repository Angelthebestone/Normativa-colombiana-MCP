/** Adaptadores normativos del sector Hacienda y Planeación: Fogafín y DNP. */
import { primerAnio } from '../../../nucleo/fecha.ts'
import { identidadDeTitulo, normalizarNumero } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../adaptador.ts'
import { deListado, filtrarPorTextoYAnio, type Pagina, type Pedido } from '../listado.ts'

const FOGAFIN = 'https://www.fogafin.gov.co'
const PORTAL_FOGAFIN = `${FOGAFIN}/asuntos-juridicos/normatividad`
// Fogafín numera aparte las de su Junta Directiva y su Director: «Resolución Junta Directiva: 001 de 2026» (medido el 2026-12-16).
const RE_ACT_FISCAL =
  /^(?<tipo>ley|decreto|resoluci[oó]n|circular\s+externa|circular|carta\s+circular)(?:\s+(?<organo>junta\s+directiva|directora?|externa))?\s*:?\s+(?:n(?:o|°|º)?\.?\s*)?(?<numero>\d+(?:[-_]\d+)?)\b/i

const ORGANO: Readonly<Record<string, string>> = { 'junta directiva': ' de Junta Directiva', director: ' del Director', directora: ' de la Directora' }

/** «Resolución» con su órgano si lo trae, para que dos «001 de 2026» no se lean como el mismo acto. */
function tipoDeFila(m: RegExpExecArray, porDefecto: string): string {
  const organo = sinTildes(m.groups?.['organo'] ?? '').toLowerCase().replace(/\s+/g, ' ')
  return `${tipoFiscal(m.groups?.['tipo'] ?? '', porDefecto)}${ORGANO[organo] ?? ''}`
}

function tipoFiscal(crudo: string, porDefecto = 'Norma'): string {
  const s = sinTildes(crudo).toLowerCase()
  if (s.startsWith('ley')) return 'Ley'
  if (s.startsWith('decreto')) return 'Decreto'
  if (s.startsWith('resolucion')) return 'Resolución'
  if (s.startsWith('circular') || s.startsWith('carta circular')) return 'Circular'
  return porDefecto
}

function extraerFogafin(p: Pagina): ActoSectorial[] {
  const tarjetas = p.$('.container-file-item')
  if (!tarjetas.length) {
    throw new CanarioError(`la página de Fogafín (${p.url}) ya no contiene elementos .container-file-item`)
  }
  const vistos = new Set<string>()
  const items: ActoSectorial[] = []
  tarjetas.each((_, el) => {
    const $el = p.$(el)
    const $a = $el.find('a[href*="/sites/default/files/"][href$=".pdf"]').first()
    const href = $a.attr('href')?.trim() ?? ''
    if (!href) return
    const url = new URL(href, FOGAFIN).toString()
    if (vistos.has(url)) return
    vistos.add(url)

    const titulo = colapsarEspacios($el.text())
    if (!titulo) return
    const desc = colapsarEspacios($el.next('.coh-style-default-section-content').text())
    const seccion = colapsarEspacios($el.closest('.coh-accordion-tabs-content').prev('.coh-accordion-title').text())
    const epigrafe = [titulo, desc, seccion ? `[${seccion}]` : ''].filter(Boolean).join(' — ')

    const id = identidadDeTitulo(titulo)
    const m = RE_ACT_FISCAL.exec(titulo)
    const anio = id?.anio ?? primerAnio(titulo)
    items.push({
      tipo: m ? tipoDeFila(m, 'Norma') : (id?.tipo ?? 'Norma'),
      numero: id?.numero ?? (m?.groups?.['numero'] ? normalizarNumero(m.groups['numero']) : ''),
      anio,
      fecha: anio,
      epigrafe,
      url,
    })
  })
  return items
}

export const fogafin = deListado({
  id: 'fogafin',
  nombre: 'Fondo de Garantías de Instituciones Financieras (Fogafín)',
  sector: 'derecho fiscal, presupuestal y financiero público, seguro de depósitos y reservas técnicas (sector Hacienda)',
  portal: PORTAL_FOGAFIN,
  acceso: 'publico',
  tiposDocumento: ['Ley', 'Decreto', 'Resolución', 'Circular'],
  areas: ['Derecho Fiscal y Presupuestal', 'Derecho Financiero'],
  cobertura:
    'Consulta las leyes, decretos, resoluciones y circulares publicados en la compilación oficial de normatividad ' +
    'de Fogafín (entidad adscrita al Ministerio de Hacienda y Crédito Público) en PDF con texto seleccionable.',
  limitaciones:
    'El portal del Ministerio de Hacienda (www.minhacienda.gov.co) bloquea peticiones automatizadas con reto antibot ' +
    'Radware/ShieldSquare; este adaptador reemplaza con Fogafín (sector Hacienda) sobre su compilación pública (sin búsqueda ' +
    'propia en el servidor y omitiendo enlaces externos a EVA Función Pública). No afirma vigencia.',
  advertencia:
    'Compilación normativa de Fogafín en PDF (reemplazo público sector Hacienda ante bloqueo antibot de MinHacienda); no afirma vigencia.',
  canario: 'institucion="fogafin", tipo="decreto", palabras="depositos", limite=3',
  paginas: () => [{ url: PORTAL_FOGAFIN }],
  leer: extraerFogafin,
  filtrar: filtrarPorTextoYAnio,
  recorte: 'local',
  aviso: 'limite',
})

const DNP = 'https://www.dnp.gov.co'
const DNP_PND = `${DNP}/normativa/leyes-plan-nacional-de-desarrollo-y-estructura-dnp`
const DNP_NORMOGRAMA = `${DNP}/normativa/normograma`
const DNP_DUR = `${DNP}/normativa/decreto-unico-reglamentario-1082-de-26-de-mayo-2015`

function paginasDnp(tipo: string | undefined): ReadonlyArray<Pedido> {
  const t = tipo ? sinTildes(tipo).trim().toLowerCase() : ''
  if (t.startsWith('decreto')) return [{ url: DNP_DUR, tipo: 'Decreto' }, { url: DNP_PND }]
  if (t.startsWith('ley')) return [{ url: DNP_PND, tipo: 'Ley' }]
  if (t.startsWith('resolucion') || t.startsWith('circular')) return [{ url: DNP_NORMOGRAMA }]
  return [{ url: DNP_PND }, { url: DNP_NORMOGRAMA }]
}

function extraerDnp(p: Pagina): ActoSectorial[] {
  const enlaces = p.$('a[href^="https://colaboracion.dnp.gov.co/"][href$=".pdf"], a[href^="https://colaboracion.dnp.gov.co/"][href*=".pdf?"]')
  if (!enlaces.length) {
    throw new CanarioError(`la página del DNP (${p.url}) ya no contiene enlaces PDF en colaboracion.dnp.gov.co`)
  }
  const vistos = new Set<string>()
  const items: ActoSectorial[] = []
  enlaces.each((_, el) => {
    const $a = p.$(el)
    const href = $a.attr('href')?.trim() ?? ''
    if (!href || /edicto/i.test(href)) return
    const url = href.split('#')[0]!
    if (vistos.has(url)) return
    vistos.add(url)

    const texto = colapsarEspacios($a.text())
    const epigrafe = texto && texto.length > 6 ? texto : colapsarEspacios($a.closest('tr,li,p,div').text())
    if (!epigrafe) return

    const id = identidadDeTitulo(epigrafe)
    const m = RE_ACT_FISCAL.exec(epigrafe)
    const anio = id?.anio ?? primerAnio(epigrafe)
    items.push({
      tipo: m ? tipoDeFila(m, p.tipo || 'Norma') : (id?.tipo ?? p.tipo ?? 'Norma'),
      numero: id?.numero ?? (m?.groups?.['numero'] ? normalizarNumero(m.groups['numero']) : ''),
      anio,
      fecha: anio,
      epigrafe,
      url,
    })
  })
  return items
}

export const dnp = deListado({
  id: 'dnp',
  nombre: 'Departamento Nacional de Planeación (DNP)',
  sector: 'derecho fiscal, presupuestal, planeación nacional e inversión pública',
  portal: DNP_PND,
  acceso: 'publico',
  dominiosDocumento: ['https://colaboracion.dnp.gov.co', DNP],
  tiposDocumento: ['Ley', 'Decreto', 'Resolución', 'Circular'],
  areas: ['Derecho Fiscal y Presupuestal', 'Derecho de la Contratación Estatal'],
  cobertura:
    'Consulta las leyes del Plan Nacional de Desarrollo, estructura del DNP, circulares y resoluciones internas y los ' +
    'actos compilados del Decreto Único Reglamentario 1082 de 2015 alojados en colaboracion.dnp.gov.co.',
  limitaciones:
    'Sin tipo="decreto" no descarga el compendio de DUR 1082/2015 (3,4 MB) para mantener latencia baja; enlaces heredados en ' +
    'HTTP de Presidencia quedan fuera por seguridad TLS y no consulta documentos CONPES del aplicativo SisCONPES. No afirma vigencia.',
  advertencia:
    'Cubre leyes de PND/estructura, circulares/resoluciones y (con tipo="decreto") DUR 1082 del DNP en PDF; no afirma vigencia.',
  canario: 'institucion="dnp", tipo="circular", palabras="0020", limite=3',
  paginas: (o) => paginasDnp(o.tipo),
  leer: extraerDnp,
  filtrar: filtrarPorTextoYAnio,
  recorte: 'local',
  aviso: 'limite',
})
