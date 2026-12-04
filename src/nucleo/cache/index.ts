import { crearCopias } from './copias.ts'
import { crearDisco } from './disco.ts'
import { crearMemoria } from './memoria.ts'

export { cabecerasCondicionales, politicaDeCopia, TTL_BUSQUEDA_MS } from './copias.ts'
export type { Copia } from './tipos.ts'
export { claseDeNorma, identidadDeNorma, ttlDeNorma, type ClaseNorma, type Identidad } from './ttl.ts'

function crearCache() {
  return { memoria: crearMemoria(), copias: crearCopias(crearDisco()) }
}

export const cache = crearCache()
export const { obtener, poner } = cache.memoria
export const { guardarCopia, obtenerCopia, refrescarCopia } = cache.copias
