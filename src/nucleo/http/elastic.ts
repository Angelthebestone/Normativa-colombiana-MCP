import { z } from 'zod'
import { jsonConForma } from '../parse/json.ts'
import { pedirOk } from './index.ts'

/** Hasta dónde deja recorrer un índice con from/size. */
export const VENTANA_MAXIMA = 10_000

type Indice<H extends z.ZodTypeAny> = { readonly url: string; readonly quien: string; readonly hit: H }

/** Consulta por GET un índice de Elasticsearch abierto. @example consultarIndice({ url, quien: 'La relatoría', hit: HIT }, { size: 1 }) */
export async function consultarIndice<H extends z.ZodTypeAny>({ url, quien, hit }: Indice<H>, consulta: object): Promise<{ readonly total: number; readonly hits: ReadonlyArray<z.output<H>> }> {
  const rechazo = (status: number): Error => new Error(`${quien} respondió ${status}: el índice pudo cambiar de nombre, rechazar la consulta o estar en mantenimiento. No es que no haya documentos.`)
  const { cuerpo } = await pedirOk(quien, `${url}/_search?source=${encodeURIComponent(JSON.stringify(consulta))}&source_content_type=application/json`, { rechazo, accept: 'application/json' })
  const forma = z.object({ hits: z.object({ total: z.object({ value: z.number() }), hits: z.array(hit) }) })
  const { total, hits } = jsonConForma(forma, cuerpo, quien).hits
  return { total: total.value, hits }
}
