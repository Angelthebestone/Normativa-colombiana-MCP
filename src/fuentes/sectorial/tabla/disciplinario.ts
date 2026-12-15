/** Adaptador de normatividad de la Comisión Nacional de Disciplina Judicial (CNDJ). */
import { primerAnio } from '../../../nucleo/fecha.ts'
import { identidadDeTitulo } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../adaptador.ts'
import { deListado, porAnio, porTexto, todosLosCampos, type Pagina } from '../listado.ts'

const BASE = 'https://www.cndj.gov.co'
const PORTAL = `${BASE}/web/comision-nacional-de-disciplina-judicial/normatividad`

const RE_CNDJ = /^(acuerdo|ley)\s+(?:n(?:o|°|º)?\.?\s*)?(\d+(?:[-_]\d+)?)\b/i

function normalizarEnlace(href: string): string {
  const u = new URL(href, BASE)
  // Medido el 2026-12-15: dos enlaces heredados apuntan a uat.cndj.gov.co (certificado vencido); www.cndj.gov.co sirve la misma ruta HTTP 200.
  if (u.hostname === 'uat.cndj.gov.co') u.hostname = 'www.cndj.gov.co'
  return u.toString()
}

function extraerCndj(p: Pagina): ActoSectorial[] {
  const filas = p.$('tr').filter((_, tr) => p.$(tr).find('a[href*="/documents/"]').length > 0)
  if (!filas.length) {
    throw new CanarioError(`la tabla de normatividad de la CNDJ (${p.url}) ya no contiene filas con enlaces /documents/`)
  }

  const vistos = new Set<string>()
  const items: ActoSectorial[] = []
  filas.each((_, tr) => {
    const $tr = p.$(tr)
    const celdas = $tr.find('td')
    const enlace = $tr.find('a[href*="/documents/"]').first()
    const href = enlace.attr('href')?.trim() ?? ''
    if (!href) return
    const url = normalizarEnlace(href)
    if (vistos.has(url)) return
    vistos.add(url)

    const tituloAttr = colapsarEspacios((enlace.attr('title') ?? '').replace(/^Ver\s+/i, ''))
    const textoCelda = colapsarEspacios(celdas.eq(0).text())
    const fecha = colapsarEspacios(celdas.eq(1).text())
    const epigrafe = textoCelda || tituloAttr
    if (!epigrafe) return

    const id = identidadDeTitulo(tituloAttr || epigrafe)
    const m = RE_CNDJ.exec(tituloAttr || epigrafe)
    const tipo = m ? (sinTildes(m[1]!).toLowerCase() === 'ley' ? 'Ley' : 'Acuerdo') : (id?.tipo ?? 'Acuerdo')
    const anio = id?.anio || primerAnio(tituloAttr) || primerAnio(fecha) || primerAnio(epigrafe)
    items.push({
      tipo,
      numero: id?.numero ?? m?.[2] ?? '',
      anio,
      fecha: fecha || anio,
      epigrafe,
      url,
    })
  })
  return items
}

export const cndj = deListado({
  id: 'cndj',
  nombre: 'Comisión Nacional de Disciplina Judicial (CNDJ)',
  sector: 'derecho disciplinario, ética judicial y reglamento disciplinario',
  portal: PORTAL,
  acceso: 'publico',
  dominiosDocumento: [BASE, 'https://www.ramajudicial.gov.co'],
  tiposDocumento: ['Acuerdo', 'Ley'],
  areas: ['Derecho Disciplinario'],
  cobertura:
    'Consulta los acuerdos reglamentarios de la Comisión Nacional de Disciplina Judicial (y leyes disciplinarias compiladas) ' +
    'en su página oficial de normatividad en PDF.',
  limitaciones:
    'Solo indexa la tabla oficial de normatividad en Liferay (~20 actos reglamentarios publicados); las providencias de relatoría ' +
    'están fuera de esta tabla y varios PDF son escaneados (se devuelven como imágenes). No afirma estado de vigencia.',
  advertencia:
    'Cubre la tabla de normatividad de la CNDJ en PDF (varios escaneados); no afirma estado de vigencia.',
  canario: 'institucion="cndj", tipo="acuerdo", palabras="reglamento", limite=3',
  paginas: () => [{ url: PORTAL }],
  leer: extraerCndj,
  filtrar: (xs, o) => porAnio(porTexto(xs, o.texto, todosLosCampos), o.anio),
  recorte: 'local',
  aviso: 'limite',
})
