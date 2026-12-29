import { TEXTO_OPCIONAL_RECORTADO } from '../../../nucleo/parse/json.ts'
import { z } from 'zod'
import { consultarIndice } from '../../../nucleo/http/elastic.ts'
import { sinDatosDePersonas } from '../../../nucleo/parse/cedulas.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'

// El índice que consulta sin clave ni sesión la página pública del tesauro (medido el 2026-12-25: 14.753 documentos).
const INDICE = 'https://admin.es.prod.ssociedades.nuvu.cc/index_thesaurus'
const VISOR = 'https://tesauro.supersociedades.gov.co/jsonviewer'

export const TIPOS = {
  sentencia: ['Sentencia procedimiento mercantil', 'Sentencia en audiencia oral'],
  concepto: ['Conceptos jurídicos'],
} as const
export type Tipo = keyof typeof TIPOS

// Nunca se pide `partes`: trae nombres e identificación de quienes litigan.
const CAMPOS = ['titulo', 'descriptores', ...['tipo_contenido', 'consecutivo', 'numero_radicado', 'numero_proceso', 'fecha_sentencia', 'tema'].map((c) => `informacion.${c}`)]
const CAMPOS_BUSCADOS = ['titulo^3', 'informacion.tema^2', 'documento_principal.contenido_archivo', 'metadatos.Consideraciones', 'metadatos.Resuelve']
// El orden en que se componen las sentencias orales, que no traen un documento único.
const APARTADOS = ['Antecedentes', 'Hechos', 'Pretensiones', 'Consideraciones', 'Resuelve', 'Costas', 'Sanciones_procesales'] as const

const HIT = z.object({
  _id: z.string(),
  _source: z.object({
    titulo: z.string(),
    informacion: z.object({ tipo_contenido: z.string(), consecutivo: TEXTO_OPCIONAL_RECORTADO, numero_radicado: TEXTO_OPCIONAL_RECORTADO, numero_proceso: TEXTO_OPCIONAL_RECORTADO, fecha_sentencia: TEXTO_OPCIONAL_RECORTADO, tema: TEXTO_OPCIONAL_RECORTADO }),
    descriptores: z.array(z.object({ descriptor_principal: TEXTO_OPCIONAL_RECORTADO, descriptores_secundarios: z.array(z.string()).nullish() })).nullish(),
    documento_principal: z.object({ contenido_archivo: TEXTO_OPCIONAL_RECORTADO }).nullish(),
    metadatos: z.record(z.unknown()).nullish(),
  }),
})

export type Documento = {
  readonly id: string
  readonly url: string
  readonly clase: string
  readonly fecha: string
  readonly numero: string
  readonly proceso: string
  readonly titulo: string
  readonly tema: string
  readonly descriptores: ReadonlyArray<string>
}

function documentoDe({ _id: id, _source: s }: z.output<typeof HIT>): Documento {
  const i = s.informacion
  return {
    id,
    url: `${VISOR}/${encodeURIComponent(id)}`,
    // El índice rotula en plural cada oficio.
    clase: i.tipo_contenido === 'Conceptos jurídicos' ? 'Concepto jurídico' : i.tipo_contenido,
    fecha: i.fecha_sentencia ?? '',
    numero: i.consecutivo || i.numero_radicado || '',
    proceso: i.numero_proceso ?? '',
    titulo: colapsarEspacios(sinDatosDePersonas(s.titulo)),
    tema: i.tema ?? '',
    descriptores: (s.descriptores ?? []).flatMap((d) => (d.descriptor_principal ? [[d.descriptor_principal, ...(d.descriptores_secundarios ?? [])].join(' › ')] : [])),
  }
}

const consultar = (consulta: object) => consultarIndice({ url: INDICE, quien: 'El tesauro de la Supersociedades', hit: HIT }, consulta)

export type Filtros = { readonly tipo: Tipo; readonly texto?: string; readonly desde?: string; readonly hasta?: string; readonly pagina: number; readonly limite: number }

export async function buscar(f: Filtros): Promise<{ total: number; items: Documento[] }> {
  const filter = [
    { terms: { 'informacion.tipo_contenido.keyword': TIPOS[f.tipo] } },
    (f.desde || f.hasta) && { range: { 'informacion.fecha_sentencia': { gte: f.desde, lte: f.hasta } } },
  ].filter(Boolean)
  const { total, hits } = await consultar({
    from: (f.pagina - 1) * f.limite,
    size: f.limite,
    track_total_hits: true,
    _source: CAMPOS,
    sort: f.texto ? undefined : [{ 'informacion.fecha_sentencia': 'desc' }],
    query: { bool: { filter, must: f.texto ? [{ multi_match: { query: f.texto, fields: CAMPOS_BUSCADOS } }] : [] } },
  })
  return { total, items: hits.map(documentoDe) }
}

function textoDe({ documento_principal, metadatos }: z.output<typeof HIT>['_source']): string {
  const entero = documento_principal?.contenido_archivo
  if (entero) return entero
  return APARTADOS.flatMap((a) => {
    const v = metadatos?.[a]
    return typeof v === 'string' && v.trim() ? [`${a.replace('_', ' ').toUpperCase()}\n\n${v.trim()}`] : []
  }).join('\n\n')
}

/** El documento con su texto, o `undefined` si el id no está en el índice. */
export async function leer(id: string): Promise<(Documento & { readonly texto: string }) | undefined> {
  const tipos = Object.values(TIPOS).flat()
  const [hit] = (
    await consultar({
      size: 1,
      _source: [...CAMPOS, 'documento_principal.contenido_archivo', ...APARTADOS.map((a) => `metadatos.${a}`)],
      query: { bool: { filter: [{ ids: { values: [id] } }, { terms: { 'informacion.tipo_contenido.keyword': tipos } }] } },
    })
  ).hits
  return hit && { ...documentoDe(hit), texto: sinDatosDePersonas(textoDe(hit._source)) }
}
