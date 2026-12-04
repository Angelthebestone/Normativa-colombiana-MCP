import { pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { urlConsulta } from './enlace.ts'
import { esObjeto } from './lectura.ts'

// Medido el 2026-12-04: una búsqueda tarda ~700 ms; 40 s deja margen sin colgar al cliente.
const ESPERA_MS = 40_000

type RespuestaSic = { readonly total: number; readonly hits: readonly unknown[] }

export async function consultar(fuente: Record<string, unknown>): Promise<RespuestaSic> {
  const r = await pedir(urlConsulta(fuente), ESPERA_MS)
  if (r.status !== 200) {
    throw new Error(
      `La relatoría de la SIC respondió ${r.status} a la consulta: el índice pudo cambiar de nombre, rechazar la ` +
        `consulta o estar en mantenimiento. No es que no haya providencias.`,
    )
  }
  return respuestaDe(jsonDe<unknown>(r.cuerpo, 'la respuesta de la relatoría de la SIC'))
}

function respuestaDe(datos: unknown): RespuestaSic {
  if (!esObjeto(datos)) throw new CanarioError('la respuesta de la relatoría de la SIC no llegó como objeto')
  const hits = datos['hits']
  if (!esObjeto(hits)) throw new CanarioError('la relatoría de la SIC no trae hits')
  const total = hits['total']
  const valor = esObjeto(total) ? total['value'] : undefined
  if (typeof valor !== 'number') throw new CanarioError('la relatoría de la SIC no trae hits.total.value')
  const lista = hits['hits']
  if (!Array.isArray(lista)) throw new CanarioError('la relatoría de la SIC no trae hits.hits como lista')
  return { total: valor, hits: lista }
}
