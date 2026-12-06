import { construirConsulta, type FiltrosSic } from './consulta.ts'
import { consultar } from './peticion.ts'
import { providenciaDe, type ProvidenciaSic } from './providencia.ts'

/**
 * Busca providencias de la SIC (protección al consumidor, competencia desleal, propiedad industrial).
 *
 * ```ts
 * const { total, items } = await buscar({ texto: 'garantía', limite: 3 })
 * ```
 */
export async function buscar(filtros: FiltrosSic): Promise<{ total: number; items: ProvidenciaSic[] }> {
  const { total, hits } = await consultar(construirConsulta(filtros))
  return { total, items: hits.map(providenciaDe) }
}
