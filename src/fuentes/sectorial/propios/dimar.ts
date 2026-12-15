/** Adaptador de resoluciones de la Dirección General Marítima (DIMAR — REMAC y normativa marítima). */
import { exigirAnio, primerAnio } from '../../../nucleo/fecha.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { identidadDeTitulo, normalizarNumero } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial } from '../adaptador.ts'
import { porAnio } from '../listado.ts'

const BASE = 'https://www.dimar.mil.co'
const PORTAL = `${BASE}/normatividad/Resoluci%C3%B3n`
const RE_RES_DIMAR = /^Resoluci[oó]n\s+(?:N[°º]?\s*)?(\d+(?:[-_]\d+)?)\b/i

export default regulador({
  id: 'dimar',
  nombre: 'Dirección General Marítima (DIMAR)',
  sector: 'derecho marítimo, reglamentos marítimos colombianos (REMAC), gente de mar y capitanías de puerto',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Resolución'],
  areas: ['Derecho Marítimo'],
  cobertura:
    'Consulta las resoluciones generales de la Dirección General Marítima (DIMAR), incluidas las incorporaciones y ' +
    'modificaciones al Reglamento Marítimo Colombiano (REMAC), en PDF con texto seleccionable.',
  limitaciones:
    'Cubre únicamente resoluciones publicadas en /normatividad/Resolución (de 20 en 20 por página, filtrando en servidor ' +
    'por año y palabra clave combine); leyes y decretos marítimos externos no figuran aquí y no afirma vigencia.',
  advertencia: 'Cubre resoluciones de DIMAR (REMAC y actos marítimos) en páginas de 20; no afirma vigencia.',
  canario: 'institucion="dimar", palabras="remac", anio="2026", limite=3',
  async buscar(opts) {
    const params = new URLSearchParams()
    if (opts.texto?.trim()) params.set('combine', opts.texto.trim())
    if (opts.anio) {
      exigirAnio(opts.anio)
      params.set('ano', opts.anio)
    }
    const qs = params.toString()
    const url = qs ? `${PORTAL}?${qs}` : PORTAL
    const r = await pedir(url, 30_000)
    if (r.status !== 200) throw new Error(`El portal de DIMAR respondió ${r.status}.`)

    const $ = cargar(r.cuerpo)
    const tarjetas = $('.card-normative')
    if (!tarjetas.length && !qs) {
      throw new CanarioError(`la página de normatividad de DIMAR (${url}) ya no contiene tarjetas .card-normative`)
    }

    const vistos = new Set<string>()
    const actos: ActoSectorial[] = []
    tarjetas.each((_, el) => {
      const $t = $(el)
      const href = $t.find('a.button[href$=".pdf"], a[href*="/sites/default/files/"]').first().attr('href')?.trim() ?? ''
      if (!href) return
      const docUrl = new URL(href, BASE).toString()
      if (vistos.has(docUrl)) return
      vistos.add(docUrl)

      const encabezado = colapsarEspacios($t.find('.card-normative__header').text())
      const desc = colapsarEspacios($t.find('.card-normative__paragraph').text())
      const epigrafe = [encabezado, desc].filter(Boolean).join(' — ')
      if (!epigrafe) return

      const id = identidadDeTitulo(encabezado)
      const m = RE_RES_DIMAR.exec(encabezado)
      const anio = id?.anio ?? primerAnio(encabezado) ?? primerAnio(desc)
      actos.push({
        tipo: 'Resolución',
        numero: id?.numero ?? (m?.[1] ? normalizarNumero(m[1]) : ''),
        anio,
        fecha: anio,
        epigrafe,
        url: docUrl,
      })
    })

    const filtrados = porAnio(actos, opts.anio)
    const limite = opts.limite ?? 10
    return { items: filtrados.slice(0, limite), total: filtrados.length, url }
  },
})
