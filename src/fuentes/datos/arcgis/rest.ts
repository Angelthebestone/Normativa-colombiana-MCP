import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { textoONada } from '../../../nucleo/parse/texto.ts'
import type { DescriptorFuente } from '../../../nucleo/dominios/tipos.ts'
import type { Campos } from '../tipos.ts'

export type ConfigArcgis = {
  readonly descriptor: DescriptorFuente
  readonly carpetas: ReadonlyArray<string>
  readonly ejemploId: string
  /** El portal responde `?f=sitemap` vacío: hay que listar sus carpetas una a una. */
  readonly sinSitemap?: true
  /** Palabras que nombran al portal entero y que sus servicios no repiten. */
  readonly propias?: ReadonlyArray<string>
}

export type Campo = { readonly nombre: string; readonly alias: string; readonly tipo: string }

/** ArcGIS contesta HTTP 200 con el fallo dentro. */
export type ConError = { readonly error?: Campos<'code' | 'message'> }

export type ConsultaJson = ConError & Campos<'fields' | 'features' | 'exceededTransferLimit'>

// Las de auditoría (quién y cuándo editó la fila en el servidor) no son datos del conjunto: «created_date» no es la fecha del registro.
export const CAMPOS_OMITIDOS = new Set(['objectid', 'fid', 'oid', 'globalid', 'shape', 'shape__area', 'shape__length', 'st_area(shape)', 'st_length(shape)', 'ruleid', 'created_user', 'created_date', 'last_edited_user', 'last_edited_date', 'creationdate', 'creator', 'editdate', 'editor'])

export const texto = (v: unknown): string | undefined => textoONada(typeof v === 'string' ? v.replace(/<[^>]+>/g, ' ') : v)

export const errorArcgis = (que: string, { code, message }: Campos<'code' | 'message'>): Error =>
  new Error(`${que} respondió error ${texto(code) ?? ''}: ${texto(message) ?? 'sin detalle'}.`)

export async function traerJson<T>(url: string, que: string): Promise<T> {
  return jsonDe<T>(cuerpoOk(await pedir(url, { accept: 'application/json', plazo: 30_000 }), que), que)
}
