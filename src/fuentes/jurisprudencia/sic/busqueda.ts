import { construirConsulta, type FiltrosSic } from './consulta.ts'
import { consultar } from './peticion.ts'
import { providenciaDe, type ProvidenciaSic } from './providencia.ts'

/**
 * Busca providencias en la relatoría de la SIC: las que dicta como juez en protección al consumidor,
 * competencia desleal y propiedad industrial.
 *
 * ```ts
 * const { total, items } = await buscar({ texto: 'garantía', limite: 3 })
 * // items: hasta 3 providencias con fecha, expediente, temas y enlace al visor; total: todas las que casan
 * ```
 */
export async function buscar(filtros: FiltrosSic): Promise<{ total: number; items: ProvidenciaSic[] }> {
  const { total, hits } = await consultar(construirConsulta(filtros))
  return { total, items: hits.map(providenciaDe) }
}
