import { ArgumentoInvalidoError } from '../../../nucleo/parse/errores.ts'
import type { TipoProceso, TipoProvidencia } from './providencia.ts'

export const LIMITE_POR_DEFECTO = 10
// Tope de 20: el listado no pide el texto completo y una página mayor no aporta al agente.
export const TOPE_LIMITE = 20
// Medido el 2026-12-04: from=10000&size=20 responde 400 («must be less than or equal to: [10000]»)
// y from=9980&size=20 responde 200; es el max_result_window por defecto de Elasticsearch.
const VENTANA_MAXIMA = 10_000
export const ANIO_MINIMO = 1900
export const ANIO_MAXIMO = 2100

export type FiltrosSic = {
  readonly texto?: string | undefined
  readonly tema?: string | undefined
  readonly expediente?: { readonly anio: string; readonly numero: string } | undefined
  readonly tipoProceso?: TipoProceso | undefined
  readonly tipoProvidencia?: TipoProvidencia | undefined
  readonly desde?: number | undefined
  readonly hasta?: number | undefined
  readonly limite?: number | undefined
  readonly pagina?: number | undefined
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

const CAMPOS_TESAURO = [
  'tesauro.categoria.nombre',
  'tesauro.descriptor.nombre',
  'tesauro.restrictor.nombre',
] as const

const CAMPOS_TEXTO = ['archivos.contenido_archivo^2', ...CAMPOS_TESAURO] as const

const anioValido = (anio: number): boolean =>
  Number.isInteger(anio) && anio >= ANIO_MINIMO && anio <= ANIO_MAXIMO

function rangoDeAnios(desde: number | undefined, hasta: number | undefined): Record<string, string> | null {
  if (desde === undefined && hasta === undefined) return null
  if ((desde !== undefined && !anioValido(desde)) || (hasta !== undefined && !anioValido(hasta))) {
    throw new ArgumentoInvalidoError(
      `Los años del filtro van con cuatro dígitos, entre ${ANIO_MINIMO} y ${ANIO_MAXIMO} (por ejemplo, 2015).`,
    )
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
  // El expediente se publica partido en año (2 dígitos) y número; se exigen los dos, no una coincidencia parcial.
  if (filtros.expediente) {
    lista.push({ term: { 'informacion.ano_expediente': filtros.expediente.anio } })
    lista.push({ term: { 'informacion.numero_expediente': filtros.expediente.numero } })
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
  const tema = filtros.tema?.trim() ?? ''
  if (filtros.texto !== undefined && !texto) {
    throw new ArgumentoInvalidoError('El término de búsqueda está vacío: omítelo para listar lo más reciente.')
  }
  if (filtros.tema !== undefined && !tema) {
    throw new ArgumentoInvalidoError('El término del tesauro está vacío: omítelo para listar lo más reciente.')
  }
  if (texto && tema) {
    throw new ArgumentoInvalidoError('Usa texto o tema, no los dos: uno busca en todo el fallo y el otro solo en el tesauro.')
  }
  const limiteCrudo = filtros.limite ?? LIMITE_POR_DEFECTO
  const paginaCruda = filtros.pagina ?? 1
  if (!Number.isFinite(limiteCrudo) || !Number.isFinite(paginaCruda)) {
    throw new ArgumentoInvalidoError('limite y pagina van como números enteros (por ejemplo, 10 y 1).')
  }
  const limite = Math.min(Math.max(Math.trunc(limiteCrudo), 1), TOPE_LIMITE)
  const pagina = Math.max(Math.trunc(paginaCruda), 1)
  const desde = (pagina - 1) * limite
  if (desde + limite > VENTANA_MAXIMA) {
    throw new ArgumentoInvalidoError(
      `La página ${pagina} con limite ${limite} pide resultados más allá de los ${VENTANA_MAXIMA} que la SIC ` +
        `deja recorrer: con limite ${limite}, la página máxima es ${Math.floor(VENTANA_MAXIMA / limite)}.`,
    )
  }
  const must = texto
    ? [{ multi_match: { query: texto, fields: CAMPOS_TEXTO } }]
    : tema
      ? [{ multi_match: { query: tema, fields: CAMPOS_TESAURO, type: 'phrase' } }]
      : []
  return {
    from: desde,
    size: limite,
    track_total_hits: true,
    _source: CAMPOS_LISTADO,
    // Sin consulta de texto no hay puntuación que ordene: lo más reciente primero.
    ...(texto || tema ? {} : { sort: [{ 'informacion.fecha_providencia': 'desc' }] }),
    query: { bool: { filter: filtrosElastic(filtros), must } },
  }
}

export function consultaPorId(id: string): Record<string, unknown> {
  return { size: 1, _source: CAMPOS_LECTURA, query: { ids: { values: [id] } } }
}
