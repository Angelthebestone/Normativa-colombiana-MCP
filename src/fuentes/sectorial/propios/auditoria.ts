/** Adaptador de normatividad y conceptos jurídicos de la Auditoría General de la República (Liferay). */
import { pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial } from '../adaptador.ts'
import { porAnio } from '../listado.ts'

const BASE = 'https://www.auditoria.gov.co'
const PORTAL = `${BASE}/web/guest/auditoria/normatividad/resoluciones`
const BUSCADOR = `${BASE}/web/guest/auditoria/normatividad/resoluciones`
const PORTLET = 'com_liferay_document_library_web_portlet_DLPortlet_INSTANCE_Jjx7nXQXAbGp'
const REPO = '20123'
const CARPETA_RESOLUCIONES = '119348'
const CARPETA_CONCEPTOS_2026 = '3809705'

function metadatosDeNombre(nombre: string, carpetaConceptos: boolean): { tipo: string; numero: string; anio: string } {
  const limpio = nombre.replace(/\.pdf$/i, '')
  if (carpetaConceptos || /\bconcepto\b/i.test(limpio)) {
    const m = limpio.match(/Concepto\s+(\d+(?:\.\d+)*)[.-](\d{4})/i)
    return { tipo: 'Concepto', numero: m?.[1] ?? '', anio: m?.[2] ?? (limpio.match(/\b((?:19|20)\d{2})\b/)?.[1] ?? '') }
  }
  const mRes = limpio.match(/Res(?:oluci[oó]n)?[_\s]+(?:Org[aá]nica|Reglamentaria|Ordinaria)?[_\s]*(\d+)[_\s-]+(\d{4})/i)
  if (mRes) return { tipo: 'Resolución', numero: mRes[1] ?? '', anio: mRes[2] ?? '' }
  const mCir = limpio.match(/Circular[_\s]+(\d+)[_\s-]+(\d{4})/i)
  if (mCir) return { tipo: 'Circular', numero: mCir[1] ?? '', anio: mCir[2] ?? '' }
  return { tipo: 'Resolución', numero: '', anio: limpio.match(/\b((?:19|20)\d{2})\b/)?.[1] ?? '' }
}

function extraerNombreDeHref(href: string): string {
  const path = href.split('?')[0] ?? ''
  const seg = path.split('/').find((p) => /\.pdf$/i.test(p)) ?? ''
  return decodeURIComponent(seg.replace(/\+/g, ' '))
}

function extraerFilas(html: string, url: string, esConceptos: boolean): ActoSectorial[] {
  const $ = cargar(html)
  const enlaces = $('a[href*="/documents/"]').filter((_, a) => {
    const h = $(a).attr('href') ?? ''
    return /\.pdf(?:\/|\?|$)/i.test(h) && !h.includes('Politica-editorial') && !h.includes('Normograma+Auditoria')
  })
  if (!enlaces.length && !$('.alert-info, .taglib-empty-result-message, .empty-result-message').length) {
    throw new CanarioError(`la página de Auditoría General (${url}) no trae ni documentos ni aviso de vacío`)
  }
  const vistos = new Set<string>()
  const items: ActoSectorial[] = []
  enlaces.each((_, el) => {
    const href = $(el).attr('href')?.trim() ?? ''
    if (!href) return
    const abs = new URL(href, BASE).toString()
    const clave = abs.split('?')[0] ?? abs
    if (vistos.has(clave)) return
    vistos.add(clave)

    const nombre = colapsarEspacios(extraerNombreDeHref(abs) || $(el).text())
    if (!nombre) return
    const { tipo, numero, anio } = metadatosDeNombre(nombre, esConceptos)
    items.push({
      tipo,
      numero,
      anio,
      fecha: anio,
      epigrafe: nombre.replace(/\.pdf$/i, ''),
      url: abs,
    })
  })
  return items
}

export default regulador({
  id: 'auditoria',
  nombre: 'Auditoría General de la República',
  sector: 'control fiscal, vigilancia fiscal territorial y gestión pública',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Resolución', 'Circular', 'Concepto'],
  areas: ['Derecho Fiscal y Presupuestal'],
  cobertura:
    'Consulta las resoluciones (orgánicas, reglamentarias y ordinarias), circulares y conceptos jurídicos de la ' +
    'Auditoría General de la República en su biblioteca documental pública (PDF).',
  limitaciones:
    'Reemplaza a Contaduría General como candidata inicial de Derecho Fiscal y Presupuestal tras medirse el 2026-12-15 ' +
    'que www.contaduria.gov.co rechaza/corta conexiones TCP consecutivas (3/4 timeouts en curl y fallo en Node). ' +
    'Sin palabras lista los conceptos recientes de 2026; con palabras usa el buscador de Document Library sobre ' +
    'resoluciones (la primera página de resultados). No publica estado de vigencia.',
  advertencia:
    'Cubre resoluciones y conceptos en PDF de la Auditoría General de la República; no afirma vigencia.',
  canario: 'institucion="auditoria", palabras="fiscal", limite=3',
  async buscar(opts) {
    const texto = opts.texto?.trim()
    const soloConceptos = opts.tipo ? sinTildes(opts.tipo).toLowerCase().startsWith('concepto') : false
    let url: string
    if (texto && !soloConceptos) {
      const p = new URLSearchParams({
        p_p_id: PORTLET,
        p_p_lifecycle: '0',
        [`_${PORTLET}_mvcRenderCommandName`]: '/document_library/search',
        [`_${PORTLET}_keywords`]: texto,
        [`_${PORTLET}_repositoryId`]: REPO,
        [`_${PORTLET}_searchFolderId`]: CARPETA_RESOLUCIONES,
      })
      url = `${BUSCADOR}?${p}`
    } else {
      url = `${BASE}/web/guest/auditoria/normatividad/conceptos-juridicos/-/document_library/h6j3F7UA67se/view/${CARPETA_CONCEPTOS_2026}`
    }
    const r = await pedir(url, 30_000)
    if (r.status !== 200) throw new Error(`El portal de Auditoría General respondió ${r.status}.`)

    let items = extraerFilas(r.cuerpo, url, soloConceptos || !texto)
    if (texto && soloConceptos) {
      const aguja = sinTildes(texto).toLowerCase()
      items = items.filter((a) => sinTildes(`${a.tipo} ${a.numero} ${a.anio} ${a.epigrafe}`).toLowerCase().includes(aguja))
    }
    const filtrados = porAnio(items, opts.anio)
    const limite = opts.limite ?? 10
    return {
      items: filtrados.slice(0, limite),
      total: filtrados.length,
      url,
    }
  },
})
