import { crearCopias } from './cache/copias.ts'
import { crearDisco } from './cache/disco.ts'
import { crearMemoria } from './cache/memoria.ts'

export { cabecerasCondicionales, politicaDeCopia, TTL_BUSQUEDA_MS } from './cache/copias.ts'
export type { Copia } from './cache/tipos.ts'
export { claseDeNorma, identidadDeNorma, ttlDeNorma, type ClaseNorma, type Identidad } from './cache/ttl.ts'

export function crearCache() {
  return { memoria: crearMemoria(), copias: crearCopias(crearDisco()) }
}

export type Cache = ReturnType<typeof crearCache>

/** Una sola por proceso: la comparten todas las herramientas. */
export const cache = crearCache()
export const { obtener, poner } = cache.memoria
export const { copiasGuardadas, guardarCopia, limpiarCopias, obtenerCopia, refrescarCopia } = cache.copias
