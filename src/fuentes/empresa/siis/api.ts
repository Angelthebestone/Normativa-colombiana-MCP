import { z } from 'zod'
import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { conForma, jsonConForma } from '../../../nucleo/parse/json.ts'

export const PORTAL = 'https://siis.ia.supersociedades.gov.co/'
// El buscador anónimo que usa el propio front de SIIS (medido el 2026-12-24).
const API = `${PORTAL}siis_backend/api/v1/qr`
const QUE = 'SIIS (Supersociedades)'

type Consulta<F extends z.ZodObject<z.ZodRawShape>> = { readonly indice: string; readonly campo: string; readonly forma: F; readonly cuerpo: Record<string, unknown>; readonly campos?: ReadonlyArray<string> }

/** El campo por el que se consulta se cuenta en la misma petición: si el índice lo renombra, un vacío no pasaría por «no está». */
export async function consultar<F extends z.ZodObject<z.ZodRawShape>>({ indice, campo, forma, cuerpo, campos }: Consulta<F>): Promise<ReadonlyArray<z.output<F>>> {
  const canario = { campo: { global: {}, aggs: { n: { filter: { exists: { field: campo } } } } } }
  // `campos` acota lo que viaja cuando el índice trae subcampos que no se leen.
  const _source = campos ?? Object.keys(forma.shape)
  const r = await pedir(`${API}/${indice}/_search`, { accept: 'application/json', cuerpo: JSON.stringify({ ...cuerpo, _source, aggs: canario }) })
  if (r.status === 400 || r.status === 404) throw new CanarioError(`${QUE}: el índice ${indice} rechazó la consulta (HTTP ${r.status})`)
  const respuesta = z.object({
    hits: z.object({ hits: z.array(z.object({ _source: z.unknown() })) }),
    aggregations: z.object({ campo: z.object({ n: z.object({ doc_count: z.number() }) }) }),
  })
  const { hits, aggregations } = jsonConForma(respuesta, cuerpoOk(r, QUE, 'consultar'), QUE)
  if (!aggregations.campo.n.doc_count) throw new CanarioError(`${QUE}: ningún documento de ${indice} trae ya "${campo}"`)
  return hits.hits.map((h) => conForma(forma, h._source, `${QUE}, índice ${indice}:`) as z.output<F>)
}
