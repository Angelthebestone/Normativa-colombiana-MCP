/** Adaptador del Buscador de Actos Administrativos y Sanciones de la SIC (Elasticsearch JSON). */
import { exigirAnio } from '../../../nucleo/fecha.ts'
import { pedirJson } from '../../../nucleo/http/index.ts'
import { normalizarNumero } from '../../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial, type OpcionesSectorial } from '../adaptador.ts'

const BASE = 'https://buscadoractos.sic.gov.co'
const PORTAL = `${BASE}/#/`
const SEARCH_URL = `${BASE}/sic-actos/_search`

type InfoActo = {
  readonly tipo?: string
  readonly numero?: string
  readonly fecha?: string
  readonly dependencia?: string
  readonly numero_radicacion?: string
  readonly ano_radicacion?: string
}

type Subclase = { readonly nombre_clase?: string; readonly nombre?: string }

type HitActo = {
  readonly _id?: string
  readonly _source?: {
    readonly acto?: {
      readonly informacion_acto?: ReadonlyArray<InfoActo>
      readonly subclases?: ReadonlyArray<Subclase>
    }
  }
}

type EsRespuesta = {
  readonly hits?: { readonly total?: { readonly value?: number }; readonly hits?: ReadonlyArray<HitActo> }
}

function tipoFiltro(tipo: string | undefined): string | undefined {
  if (!tipo) return undefined
  const t = sinTildes(tipo).trim().toLowerCase()
  if (t.startsWith('resolucion')) return 'RE-RESOLUCION'
  if (t.startsWith('sentencia')) return 'SE-SENTENCIA'
  return undefined
}

function tipoLegible(crudo: string | undefined): string {
  if (crudo === 'RE-RESOLUCION') return 'Resolución'
  if (crudo === 'SE-SENTENCIA') return 'Sentencia'
  return crudo || 'Acto'
}

function construirConsulta(o: OpcionesSectorial, limite: number): Record<string, unknown> {
  const must: Record<string, unknown>[] = []
  const filter: Record<string, unknown>[] = []
  const txt = o.texto?.trim()
  if (txt) {
    must.push({
      multi_match: {
        query: txt,
        fields: [
          'acto.informacion_acto.numero^3',
          'acto.informacion_acto.dependencia^2',
          'acto.subclases.nombre_clase^2',
          'acto.contenido_archivo',
        ],
      },
    })
  }
  const tp = tipoFiltro(o.tipo)
  if (tp) filter.push({ term: { 'acto.informacion_acto.tipo.keyword': tp } })
  if (o.anio) {
    exigirAnio(o.anio)
    filter.push({ range: { 'acto.informacion_acto.fecha': { gte: `${o.anio}-01-01`, lte: `${o.anio}-12-31` } } })
  }
  return {
    size: limite,
    _source: ['acto.informacion_acto', 'acto.subclases'],
    sort: txt ? ['_score', { 'acto.informacion_acto.fecha': 'desc' }] : [{ 'acto.informacion_acto.fecha': 'desc' }],
    query: must.length || filter.length ? { bool: { ...(must.length ? { must } : {}), ...(filter.length ? { filter } : {}) } } : { match_all: {} },
  }
}

function actoDe(hit: HitActo): ActoSectorial | null {
  const id = hit._id?.trim()
  const info = hit._source?.acto?.informacion_acto?.[0]
  if (!id || !info) return null
  const tipo = tipoLegible(info.tipo)
  const numero = info.numero?.trim() ? normalizarNumero(info.numero) : ''
  const fecha = info.fecha?.slice(0, 10) ?? ''
  const anio = fecha.slice(0, 4)
  const sub = hit._source?.acto?.subclases?.[0]
  const clase = [sub?.nombre_clase, sub?.nombre].filter(Boolean).join(': ')
  const rad = info.ano_radicacion && info.numero_radicacion ? `Rad. ${info.ano_radicacion}-${info.numero_radicacion}` : ''
  const epigrafe = colapsarEspacios([info.dependencia, clase, rad].filter(Boolean).join(' — ')) || `${tipo} ${numero}`
  return { tipo, numero, anio, fecha, epigrafe, url: `${BASE}/sic-actos/_doc/${encodeURIComponent(id)}` }
}

export default regulador({
  id: 'sic_actos',
  nombre: 'SIC Actos y Sanciones',
  sector: 'protección de datos personales (habeas data), consumidor, competencia, cámaras de comercio y metrología legal',
  portal: PORTAL,
  acceso: 'publico',
  tiposDocumento: ['Resolución', 'Sentencia'],
  areas: [
    'Derecho de Protección de Datos Personales (Habeas Data)',
    'Derecho del Consumo',
    'Derecho de Propiedad Intelectual',
    'Derecho de la Competencia',
  ],
  cobertura:
    'Consulta las resoluciones administrativas sancionatorias, recursos y sentencias indexados en el Buscador de Actos ' +
    'Administrativos de la SIC (protección de datos personales, consumidor, competencia, cámaras y metrología legal), con texto completo.',
  limitaciones:
    'Indexa actos administrativos y sentencias de delegaturas publicados en buscadoractos.sic.gov.co (no reemplaza la Circular ' +
    'Única ni la relatoría judicial dedicada sic_relatoria); las consultas con palabras devuelven las coincidencias más relevantes. No afirma firmeza ni vigencia.',
  advertencia: 'Actos y sanciones de la SIC desde buscadoractos.sic.gov.co; no afirma firmeza ni vigencia.',
  canario: 'institucion="sic_actos", tipo="resolución", anio="2023", palabras="3619 neogas", limite=3',
  async buscar(opts) {
    const limite = opts.limite ?? 10
    const res = await pedirJson<EsRespuesta>(SEARCH_URL, construirConsulta(opts, limite), 35_000)
    const lista = res.hits?.hits
    if (!Array.isArray(lista)) {
      throw new CanarioError('el buscador de actos de la SIC no devolvió hits.hits como lista')
    }
    const items = lista.map(actoDe).filter((a): a is ActoSectorial => a !== null)
    if (lista.length > 0 && !items.length) {
      throw new CanarioError('los resultados de buscadoractos.sic.gov.co ya no traen informacion_acto')
    }
    return {
      items,
      ...(typeof res.hits?.total?.value === 'number' ? { total: res.hits.total.value } : {}),
      url: PORTAL,
    }
  },
})
