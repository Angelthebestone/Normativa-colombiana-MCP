/** Adaptador de resoluciones y circulares del Ministerio del Deporte (MinDeporte). */
import { primerAnio } from '../../../nucleo/fecha.ts'
import { identidadDeTitulo, normalizarNumero } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial, OpcionesSectorial } from '../adaptador.ts'
import { deListado, filtrarPorTextoYAnio, type Pagina, type Pedido } from '../listado.ts'

const BASE = 'https://www.mindeporte.gov.co'
const PREFIJO_RES =
  `${BASE}/transparencia-y-acceso-a-informacion-publica/2-normativa/2-1-normatividad/normatividad-general-y-reglamentaria/resoluciones`
const PREFIJO_CIRC =
  `${BASE}/mindeporte/quienes-somos/dependencias/direccion-inspeccion-vigilancia-y-control/grupo-interno-de-trabajo-deporte-profesional/documentos-y-circulares-`

function paginasMindeporte(o: OpcionesSectorial): ReadonlyArray<Pedido> {
  const anios = o.anio ? [o.anio] : ['2026', '2025']
  const t = o.tipo ? sinTildes(o.tipo).trim().toLowerCase() : ''
  if (t.startsWith('circular')) {
    const aniosCirc = o.anio ? [o.anio] : [anios[0]!]
    return aniosCirc.map((a) => ({ url: `${PREFIJO_CIRC}${a}`, tipo: 'Circular' }))
  }
  if (t.startsWith('resolucion')) {
    return anios.map((a) => ({ url: `${PREFIJO_RES}/${a}`, tipo: 'Resolución' }))
  }
  const pedidos: Pedido[] = anios.map((a) => ({ url: `${PREFIJO_RES}/${a}`, tipo: 'Resolución' }))
  pedidos.push({ url: `${PREFIJO_CIRC}${anios[0]}`, tipo: 'Circular' })
  return pedidos
}

const RE_DOC_MD = /^(resoluci[oó]n|circular(?:\s+externa)?|decreto)\s+(?:n(?:o|°|º)?\.?\s*)?(\d+(?:[-_]\d+)?)\b/i

function textoDeTarjeta($a: ReturnType<Pagina['$']>): { titulo: string; epigrafe: string; fecha: string } {
  const textoEnlace = colapsarEspacios($a.text()).replace(/^[-•\s]+/, '')
  const $prev = $a.closest('ul').prev('a')
  if ($prev.length) {
    const titulo = colapsarEspacios($prev.find('p').eq(0).text())
    const desc = colapsarEspacios($prev.find('p').eq(1).text())
    const fecha = colapsarEspacios($prev.find('p').eq(2).text())
    const epigrafe = [titulo, desc].filter(Boolean).join(' — ')
    if (epigrafe) return { titulo, epigrafe, fecha }
  }
  return { titulo: textoEnlace, epigrafe: textoEnlace, fecha: '' }
}

function extraerMindeporte(p: Pagina): ActoSectorial[] {
  const enlaces = p.$('a[href*="/files/"][href$=".pdf"], a[href*="/files/"][href*=".pdf?"]')
  const paginaConocida =
    p.url.endsWith('/resoluciones/2026') || p.url.endsWith('/resoluciones/2025') || p.url.endsWith('circulares-2026')
  if (!enlaces.length && paginaConocida) {
    throw new CanarioError(`la página de MinDeporte (${p.url}) ya no contiene enlaces PDF en /files/`)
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

    const { titulo, epigrafe, fecha } = textoDeTarjeta($a)
    if (!epigrafe) return

    const id = identidadDeTitulo(titulo || epigrafe)
    const m = RE_DOC_MD.exec(titulo || epigrafe)
    const tipoCrudo = m?.[1] ?? p.tipo ?? id?.tipo ?? 'Norma'
    const tipo = sinTildes(tipoCrudo).toLowerCase().startsWith('circular') ? 'Circular' : p.tipo || id?.tipo || 'Resolución'
    const numero = id?.numero ?? (m?.[2] ? normalizarNumero(m[2]) : '')
    const anio = id?.anio || primerAnio(titulo) || primerAnio(epigrafe) || primerAnio(p.url)
    items.push({
      tipo,
      numero,
      anio,
      fecha: fecha || anio,
      epigrafe,
      url,
    })
  })
  return items
}

export const mindeporte = deListado({
  id: 'mindeporte',
  nombre: 'Ministerio del Deporte (MinDeporte)',
  sector: 'derecho deportivo, inspección vigilancia y control del deporte profesional y recreación',
  portal: PREFIJO_RES,
  acceso: 'publico',
  tiposDocumento: ['Resolución', 'Circular'],
  areas: ['Derecho Deportivo'],
  cobertura:
    'Consulta las resoluciones generales (por año) y circulares de deporte profesional publicadas por el Ministerio ' +
    'del Deporte en PDF en /files/.',
  limitaciones:
    'Sin año consulta resoluciones de 2026 y 2025 y circulares de 2026 (índices Laravel por año); con año consulta ese año ' +
    'específico. Los actos escaneados se devuelven como imágenes; no afirma estado de vigencia.',
  advertencia:
    'Cubre resoluciones y circulares de MinDeporte por año en PDF (sin año consulta 2025-2026); no afirma vigencia.',
  canario: 'institucion="mindeporte", tipo="resolucion", anio="2026", palabras="deporte", limite=3',
  paginas: paginasMindeporte,
  leer: extraerMindeporte,
  filtrar: filtrarPorTextoYAnio,
  recorte: 'local',
  aviso: 'limite',
})
