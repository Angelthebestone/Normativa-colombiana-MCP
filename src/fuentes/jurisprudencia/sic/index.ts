import { z } from 'zod'
import { pedirOk } from '../../../nucleo/http/index.ts'
import { sinCedulas } from '../../../nucleo/parse/cedulas.ts'
import { conForma, jsonDe } from '../../../nucleo/parse/json.ts'

const RELATORIA = 'https://relatoria.sic.gov.co'
const CAMPOS_TESAURO = ['tesauro.categoria.nombre', 'tesauro.descriptor.nombre', 'tesauro.restrictor.nombre']
const CAMPOS_LISTADO = ['informacion.fecha_providencia', 'informacion.tipo_proceso', 'informacion.tipo_providencia', 'informacion.numero_expediente', 'informacion.ano_expediente', ...CAMPOS_TESAURO]
const CAMPOS_LECTURA = [...CAMPOS_LISTADO, 'archivos.nombre_original', 'archivos.nombre_archivo', 'archivos.contenido_archivo']

/** Hasta dónde deja recorrer el índice con from/size. */
export const VENTANA_MAXIMA = 10_000

export const PROCESOS = {
  consumidor: 'Acción de protección al consumidor',
  competencia_desleal: 'Proceso por competencia desleal',
  propiedad_industrial: 'Proceso por infracción de derechos de propiedad industrial',
  competencia_y_propiedad: 'Proceso por competencia desleal e infracción a derechos de propiedad industrial',
} as const

export type TipoProvidencia = 'Sentencia' | 'Auto'

const texto = z.string().trim().min(1)
const opcional = z.string().trim().nullish()
const conNombre = z.object({ nombre: texto })

const HIT = z.object({
  _id: texto,
  _source: z.object({
    informacion: z.object({
      fecha_providencia: texto.regex(/^\d{4}-\d{2}-\d{2}/),
      tipo_proceso: z.nativeEnum(PROCESOS),
      tipo_providencia: z.enum(['Sentencia', 'Auto']),
      ano_expediente: texto.regex(/^\d{2}$/),
      numero_expediente: texto.regex(/^\d+$/),
    }),
    tesauro: z.array(z.object({ categoria: conNombre, descriptor: conNombre, restrictor: z.object({ nombre: opcional }) })),
    archivos: z.array(z.object({ nombre_original: opcional, nombre_archivo: opcional, contenido_archivo: opcional })).default([]),
  }),
})
const RESPUESTA = z.object({ hits: z.object({ total: z.object({ value: z.number() }), hits: z.array(HIT) }) })

export type Providencia = {
  readonly id: string
  readonly url: string
  readonly tipoProceso: string
  readonly tipoProvidencia: TipoProvidencia
  readonly fecha: string
  readonly expediente: string
  readonly temas: ReadonlyArray<string>
  readonly archivos: ReadonlyArray<{ readonly nombre: string; readonly texto: string }>
}

function providenciaDe({ _id: id, _source: { informacion: i, tesauro, archivos } }: z.output<typeof HIT>): Providencia {
  return {
    id,
    url: `${RELATORIA}/visor-relatorias/${encodeURIComponent(id)}/relatoria`,
    tipoProceso: i.tipo_proceso,
    tipoProvidencia: i.tipo_providencia,
    fecha: i.fecha_providencia.slice(0, 10),
    expediente: `${i.ano_expediente}-${i.numero_expediente}`,
    temas: [...new Set(tesauro.map((t) => [t.categoria.nombre, t.descriptor.nombre, t.restrictor.nombre].filter(Boolean).join(' › ')))],
    archivos: archivos.map((a) => ({ nombre: a.nombre_original || a.nombre_archivo || 'archivo sin nombre', texto: sinCedulas(a.contenido_archivo ?? '') })),
  }
}

async function consultar(consulta: object): Promise<{ total: number; items: Providencia[] }> {
  const url = `${RELATORIA}/sic-relatoria-idx/_search?source=${encodeURIComponent(JSON.stringify(consulta))}&source_content_type=application/json`
  const rechazo = (status: number): Error =>
    new Error(`La relatoría de la SIC respondió ${status} a la consulta: el índice pudo cambiar de nombre, rechazar la consulta o estar en mantenimiento. No es que no haya providencias.`)
  const { cuerpo } = await pedirOk('La relatoría de la SIC', url, { rechazo })
  const { hits } = conForma(RESPUESTA, jsonDe(cuerpo, 'la respuesta de la relatoría de la SIC'), 'la relatoría de la SIC')
  return { total: hits.total.value, items: hits.hits.map(providenciaDe) }
}

export type Filtros = {
  readonly texto?: string
  readonly tema?: string
  readonly expediente?: { readonly anio: string; readonly numero: string }
  readonly tipoProceso?: string
  readonly tipoProvidencia?: TipoProvidencia
  readonly desde?: number
  readonly hasta?: number
  readonly limite: number
  readonly pagina: number
}

/** La última página que el índice deja pedir con ese límite. */
export const paginaMaxima = (limite: number): number => Math.floor(VENTANA_MAXIMA / limite)

export function buscar(f: Filtros): Promise<{ total: number; items: Providencia[] }> {
  const filter = [
    f.tipoProceso && { term: { 'informacion.tipo_proceso.keyword': f.tipoProceso } },
    f.tipoProvidencia && { term: { 'informacion.tipo_providencia.keyword': f.tipoProvidencia } },
    f.expediente && { term: { 'informacion.ano_expediente': f.expediente.anio } },
    f.expediente && { term: { 'informacion.numero_expediente': f.expediente.numero } },
    (f.desde || f.hasta) && { range: { 'informacion.fecha_providencia': { gte: f.desde && `${f.desde}-01-01`, lte: f.hasta && `${f.hasta}-12-31` } } },
  ].filter(Boolean)
  const must = [
    f.texto && { multi_match: { query: f.texto, fields: ['archivos.contenido_archivo^2', ...CAMPOS_TESAURO] } },
    f.tema && { multi_match: { query: f.tema, fields: CAMPOS_TESAURO, type: 'phrase' } },
  ].filter(Boolean)
  return consultar({
    from: (f.pagina - 1) * f.limite,
    size: f.limite,
    track_total_hits: true,
    _source: CAMPOS_LISTADO,
    sort: must.length ? undefined : [{ 'informacion.fecha_providencia': 'desc' }],
    query: { bool: { filter, must } },
  })
}

/** Una providencia con sus archivos, o `undefined` si el id no está en la relatoría. */
export async function leer(id: string): Promise<Providencia | undefined> {
  return (await consultar({ size: 1, _source: CAMPOS_LECTURA, query: { ids: { values: [id] } } })).items[0]
}
