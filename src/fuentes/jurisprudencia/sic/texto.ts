import { ArgumentoInvalidoError } from '../../../nucleo/parse/errores.ts'
import { consultaPorId } from './consulta.ts'
import { consultar } from './peticion.ts'
import { textoDeHit, type TextoSic } from './providencia.ts'

export class NoExisteProvidenciaSic extends Error {
  constructor(id: string) {
    super(
      `No existe una providencia con el id "${id}" en la relatoría de la SIC. ` +
        `El id sale de una búsqueda previa y distingue mayúsculas de minúsculas.`,
    )
    this.name = 'NoExisteProvidenciaSic'
  }
}

/**
 * Trae el texto completo de una providencia de la SIC, con un elemento por archivo publicado.
 *
 * ```ts
 * const { archivos } = await leerPorId('-v3pLqIBhJPyt2Nw3IQu')
 * // archivos: [{ nombre: '...', texto: 'Superintendencia de Industria y Comercio ...' }]
 * ```
 *
 * @throws NoExisteProvidenciaSic si el índice no tiene ese id.
 */
export async function leerPorId(id: string): Promise<TextoSic> {
  const limpio = id.trim()
  if (!limpio) {
    throw new ArgumentoInvalidoError('Indica el id de una providencia de la relatoría de la SIC (sale de una búsqueda previa).')
  }
  const { hits } = await consultar(consultaPorId(limpio))
  const hit = hits[0]
  if (hit === undefined) throw new NoExisteProvidenciaSic(limpio)
  return textoDeHit(hit)
}
