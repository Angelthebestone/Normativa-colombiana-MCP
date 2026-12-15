/** Adaptador del Normograma y Conceptos Jurídicos del ICBF (Drupal Views). */
import { pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial, type OpcionesSectorial } from '../adaptador.ts'

const BASE = 'https://www.icbf.gov.co'
const PORTAL = `${BASE}/tejido-juridico`
const INTERNA = `${BASE}/normograma/normativa-interna`
const CONCEPTOS = `${BASE}/concepto`

function extraerIcbf(html: string, url: string): ActoSectorial[] {
  const $ = cargar(html)
  if (!$('form[id^="views-exposed-form-normograma"]').length) {
    throw new CanarioError(`el normograma del ICBF (${url}) ya no trae el formulario de búsqueda`)
  }
  const filas = $('table tbody tr')
  const items: ActoSectorial[] = []
  filas.each((_, tr) => {
    const c = $(tr).find('td')
    if (c.length < 5) return
    const tipo = colapsarEspacios(c.eq(0).text())
    const numero = colapsarEspacios(c.eq(1).text())
    const anio = colapsarEspacios(c.eq(2).text())
    const epigrafe = colapsarEspacios(c.eq(3).text())
    const href = c.eq(4).find('a[href]').first().attr('href')?.trim() ?? ''
    if (!tipo || !href) return
    items.push({
      tipo,
      numero,
      anio,
      fecha: anio,
      epigrafe: [`${tipo} ${numero} de ${anio}`.trim(), epigrafe].filter(Boolean).join(' — '),
      url: new URL(href, BASE).toString(),
    })
  })
  return items
}

function urlDeSeccion(base: string, o: OpcionesSectorial): string {
  const p = new URLSearchParams()
  if (o.texto?.trim()) p.set('field_epigrafe_value', o.texto.trim())
  if (o.anio?.trim()) p.set('field_anio_value', o.anio.trim())
  const qs = p.toString()
  return qs ? `${base}?${qs}` : base
}

function seccionesPara(tipo: string | undefined): ReadonlyArray<string> {
  if (!tipo) return [INTERNA, CONCEPTOS]
  const t = sinTildes(tipo).trim().toLowerCase()
  if (t.startsWith('concepto')) return [CONCEPTOS]
  return [INTERNA]
}

export default regulador({
  id: 'icbf',
  nombre: 'Instituto Colombiano de Bienestar Familiar (ICBF)',
  sector: 'infancia, adolescencia, familia y protección integral',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Resolución', 'Circular', 'Acuerdo', 'Concepto'],
  areas: ['Derecho de Infancia y Adolescencia', 'Derecho de Familia'],
  cobertura:
    'Consulta el Normograma interno (resoluciones, circulares y acuerdos) y el repositorio de conceptos jurídicos ' +
    '(doctrina) del ICBF con texto extraído de sus archivos Word o PDF.',
  limitaciones:
    'Consulta la primera página de resultados por sección (hasta 100 filas); no indexa normativa externa ' +
    '(leyes y decretos están en Gestor/SUIN). El estado de vigencia solo se traslada si figura en la ficha del acto.',
  advertencia:
    'Cubre normativa interna y conceptos del ICBF (primera página por sección); no afirma vigencia por cuenta propia.',
  canario: 'institucion="icbf", tipo="concepto", palabras="infancia", limite=3',
  async buscar(opts) {
    const todos: ActoSectorial[] = []
    const urls: string[] = []
    for (const base of seccionesPara(opts.tipo)) {
      const url = urlDeSeccion(base, opts)
      const r = await pedir(url, 30_000)
      if (r.status !== 200) throw new Error(`El portal del ICBF respondió ${r.status}.`)
      todos.push(...extraerIcbf(r.cuerpo, url))
      urls.push(url)
    }
    const limite = opts.limite ?? 10
    return {
      items: todos.slice(0, limite),
      total: todos.length,
      url: urls.join(' , '),
    }
  },
})
