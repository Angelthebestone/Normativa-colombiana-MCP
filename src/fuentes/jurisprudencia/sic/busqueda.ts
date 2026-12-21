import { construirConsulta, type FiltrosSic } from './consulta.ts'
import { consultar } from './peticion.ts'
import { providenciaDe, type ProvidenciaSic } from './providencia.ts'

export async function buscar(filtros: FiltrosSic): Promise<{ total: number; items: ProvidenciaSic[] }> {
  const { total, hits } = await consultar(construirConsulta(filtros))
  return { total, items: hits.map(providenciaDe) }
}
