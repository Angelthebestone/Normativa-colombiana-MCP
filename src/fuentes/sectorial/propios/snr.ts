/** Adaptador de normativa de la Superintendencia de Notariado y Registro (instrucciones, circulares y decretos). */
import { pedir } from '../../../nucleo/http/index.ts'
import { identidadDeTitulo } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial } from '../adaptador.ts'
import { porAnio } from '../listado.ts'

const BASE = 'https://www.supernotariado.gov.co'
const PORTAL = `${BASE}/transparencia/normatividad-vigente/`
const DOMINIO_PDF = 'https://servicios.supernotariado.gov.co'

type SeccionSnr = { readonly tipo: string; readonly url: string }

const SECCIONES: ReadonlyArray<SeccionSnr> = [
  { tipo: 'Instrucción Administrativa', url: `${BASE}/transparencia/normatividad/instrucciones/` },
  { tipo: 'Circular', url: `${BASE}/transparencia/normatividad/circulares/` },
  { tipo: 'Decreto', url: `${BASE}/transparencia/normatividad/decretos/` },
]

function seccionesPara(tipo: string | undefined): ReadonlyArray<SeccionSnr> {
  if (!tipo) return SECCIONES.slice(0, 2)
  const t = sinTildes(tipo).trim().toLowerCase()
  if (t.includes('instruccion')) return [SECCIONES[0]!]
  if (t.startsWith('circular')) return [SECCIONES[1]!]
  if (t.startsWith('decreto')) return [SECCIONES[2]!]
  return SECCIONES.slice(0, 2)
}

function metadatosSnr(texto: string, tipoBase: string): { tipo: string; numero: string; anio: string } {
  const codigo = texto.match(/^(IA|CIR)-(\d{4})-(\d+)-\d+/i)
  if (codigo) {
    return {
      tipo: codigo[1]?.toUpperCase() === 'IA' ? 'Instrucción Administrativa' : 'Circular',
      numero: String(Number(codigo[3] ?? '0') || codigo[3] || ''),
      anio: codigo[2] ?? '',
    }
  }
  const id = identidadDeTitulo(texto)
  if (id) return id
  return { tipo: tipoBase, numero: '', anio: texto.match(/\b((?:19|20)\d{2})\b/)?.[1] ?? '' }
}

function extraerSnr(html: string, seccion: SeccionSnr): ActoSectorial[] {
  const $ = cargar(html)
  if (!$('form.inbus').length) {
    throw new CanarioError(`la sección ${seccion.url} de SNR ya no trae el formulario de búsqueda form.inbus`)
  }
  const enlaces = $('.contenido_download a[href*="servicios.supernotariado.gov.co/files/"]')
  const items: ActoSectorial[] = []
  enlaces.each((_, el) => {
    const $a = $(el)
    const href = $a.attr('href')?.trim() ?? ''
    const titulo = colapsarEspacios($a.text())
    if (!href || !titulo) return
    const { tipo, numero, anio } = metadatosSnr(titulo, seccion.tipo)
    items.push({
      tipo,
      numero,
      anio,
      fecha: anio,
      epigrafe: titulo,
      url: new URL(href, DOMINIO_PDF).toString(),
    })
  })
  return items
}

export default regulador({
  id: 'snr',
  nombre: 'Superintendencia de Notariado y Registro',
  sector: 'notariado, registro de instrumentos públicos e inmobiliario',
  portal: PORTAL,
  acceso: 'publico',
  dominiosDocumento: [DOMINIO_PDF],
  tiposDocumento: ['Instrucción Administrativa', 'Circular', 'Decreto'],
  areas: ['Derecho Notarial y Registral'],
  cobertura:
    'Consulta instrucciones administrativas, circulares y decretos publicados en la sección de normatividad vigente ' +
    'de la Superintendencia de Notariado y Registro (PDF alojados en servicios.supernotariado.gov.co).',
  limitaciones:
    'La sección de resoluciones del portal no expone enlaces PDF en HTML estático, por lo que esta fuente consulta ' +
    'instrucciones administrativas, circulares y decretos (hasta 20 resultados de la primera página por sección). ' +
    'El filtro de año se aplica sobre los resultados devueltos; no publica estado de vigencia.',
  advertencia:
    'Cubre instrucciones administrativas, circulares y decretos de la SNR en PDF (primera página por sección); no afirma vigencia.',
  canario: 'institucion="snr", tipo="circular", palabras="notarial", limite=3',
  async buscar(opts) {
    const secciones = seccionesPara(opts.tipo)
    const texto = opts.texto?.trim()
    const cuerpoPost = texto ? `r=${encodeURIComponent(texto)}` : undefined
    const cabeceras: Record<string, string> = cuerpoPost
      ? { 'Content-Type': 'application/x-www-form-urlencoded' }
      : {}

    const todos: ActoSectorial[] = []
    const urls: string[] = []
    for (const sec of secciones) {
      const r = await pedir(sec.url, 30_000, 'text/html,*/*', cabeceras, cuerpoPost)
      if (r.status !== 200) throw new Error(`El portal de SNR (${sec.tipo}) respondió ${r.status}.`)
      todos.push(...extraerSnr(r.cuerpo, sec))
      urls.push(sec.url)
    }

    const filtrados = porAnio(todos, opts.anio)
    const limite = opts.limite ?? 10
    return {
      items: filtrados.slice(0, limite),
      total: filtrados.length,
      url: urls.join(' , '),
    }
  },
})
