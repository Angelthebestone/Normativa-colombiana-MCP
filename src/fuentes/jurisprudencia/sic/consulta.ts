import { ArgumentoInvalidoError } from '../../../nucleo/parse/errores.ts'
import type { TipoProceso, TipoProvidencia } from './providencia.ts'

export const LIMITE_POR_DEFECTO = 10
// Tope de 20: el listado no pide el texto completo y una página mayor no aporta al agente.
export const TOPE_LIMITE = 20

export type FiltrosSic = {
  readonly texto?: string
  readonly tipoProceso?: TipoProceso
  readonly tipoProvidencia?: TipoProvidencia
  readonly desde?: number
  readonly hasta?: number
  readonly limite?: number
  readonly pagina?: number
}

// Lista blanca: `partes` y `archivos[].entidades` traen nombres y documentos de las partes, y no se piden.
const CAMPOS_LISTADO = [
  'informacion.fecha_providencia',
  'informacion.tipo_proceso',
  'informacion.tipo_providencia',
  'informacion.numero_expediente',
  'informacion.ano_expediente',
  'tesauro.categoria.nombre',
  'tesauro.descriptor.nombre',
  'tesauro.restrictor.nombre',
] as const

// El texto del fallo es público y se lee; el nombre del archivo sirve para citarlo.
const CAMPOS_LECTURA = [
  ...CAMPOS_LISTADO,
  'archivos.nombre_original',
  'archivos.nombre_archivo',
  'archivos.contenido_archivo',
] as const

const CAMPOS_TEXTO = [
  'archivos.contenido_archivo^2',
  'tesauro.categoria.nombre',
  'tesauro.descriptor.nombre',
  'tesauro.restrictor.nombre',
] as const

function rangoDeAnios(desde: number | undefined, hasta: number | undefined): Record<string, string> | null {
  if (desde === undefined && hasta === undefined) return null
  if ((desde !== undefined && !Number.isInteger(desde)) || (hasta !== undefined && !Number.isInteger(hasta))) {
    throw new ArgumentoInvalidoError('Los años del filtro van como número entero (por ejemplo, 2015).')
  }
  if (desde !== undefined && hasta !== undefined && desde > hasta) {
    throw new ArgumentoInvalidoError(`El rango de años está invertido: desde ${desde} es posterior a hasta ${hasta}.`)
  }
  return {
    ...(desde === undefined ? {} : { gte: `${desde}-01-01` }),
    ...(hasta === undefined ? {} : { lte: `${hasta}-12-31` }),
  }
}

function filtrosElastic(filtros: FiltrosSic): Record<string, unknown>[] {
  const lista: Record<string, unknown>[] = []
  if (filtros.tipoProceso) lista.push({ term: { 'informacion.tipo_proceso.keyword': filtros.tipoProceso } })
  if (filtros.tipoProvidencia) {
    lista.push({ term: { 'informacion.tipo_providencia.keyword': filtros.tipoProvidencia } })
  }
  const rango = rangoDeAnios(filtros.desde, filtros.hasta)
  if (rango) lista.push({ range: { 'informacion.fecha_providencia': rango } })
  return lista
}

/**
 * Arma la consulta de Elasticsearch que usa la relatoría de la SIC, sin hacer red.
 *
 * ```ts
 * const consulta = construirConsulta({ texto: 'garantía', tipoProceso: 'Acción de protección al consumidor', limite: 3 })
 * ```
 */
export function construirConsulta(filtros: FiltrosSic): Record<string, unknown> {
  const texto = filtros.texto?.trim() ?? ''
  if (filtros.texto !== undefined && !texto) {
    throw new ArgumentoInvalidoError('El término de búsqueda está vacío: omítelo para listar lo más reciente.')
  }
  const limite = Math.min(Math.max(Math.trunc(filtros.limite ?? LIMITE_POR_DEFECTO), 1), TOPE_LIMITE)
  const pagina = Math.max(Math.trunc(filtros.pagina ?? 1), 1)
  const must = texto ? [{ multi_match: { query: texto, fields: CAMPOS_TEXTO } }] : []
  return {
    from: (pagina - 1) * limite,
    size: limite,
    track_total_hits: true,
    _source: CAMPOS_LISTADO,
    // Sin texto no hay puntuación que ordene: lo más reciente primero.
    ...(texto ? {} : { sort: [{ 'informacion.fecha_providencia': 'desc' }] }),
    query: { bool: { filter: filtrosElastic(filtros), must } },
  }
}

export function consultaPorId(id: string): Record<string, unknown> {
  return { size: 1, _source: CAMPOS_LECTURA, query: { ids: { values: [id] } } }
}
