// Medido el 2026-09-24: el Gestor no publica ETag ni Last-Modified, y el ETag de
// IIS cambia según el nodo de la granja que contesta (en la Corte, dos ETag para
// el mismo archivo), así que If-None-Match falla contra otro nodo.

import type { Disco } from './disco.ts'
import type { Copia } from './tipos.ts'

export type PoliticaCopia = 'documento' | 'busqueda' | 'ninguna'

export const TTL_BUSQUEDA_MS = 3600 * 1000

const NO_ES_DOCUMENTO =
  /funajax|buscar|buscador|consulta|api[-_/.]|\.ashx|search|q=|&texto=|termino=|palabras=|desde=|&page=|inforestrictor/i
const ES_DOCUMENTO = /\.(?:html?|txt)$/i

export function politicaDeCopia(url: string, metodo: 'GET' | 'POST', contentType: string): PoliticaCopia {
  if (!/text\/html|application\/xhtml|text\/plain|json/i.test(contentType)) return 'ninguna'
  if (metodo === 'POST' || NO_ES_DOCUMENTO.test(url)) return 'busqueda'
  const ruta = url.split(/[?#]/)[0]!
  const esDocumento = ES_DOCUMENTO.test(ruta) || /norma\.php\?i=\d+/i.test(url) || /\/compilacion\/docs\//i.test(url)
  return esDocumento ? 'documento' : 'busqueda'
}

// Sin tope crece sin límite: una norma del Gestor pasa de 900 KB.
const MAX_COPIAS = 64

// If-Modified-Since va primero: el If-None-Match de la Supersalud no acertó ni
// una vez y Last-Modified dio 304 en todas (medido el 2026-09-24). No se mandan
// los dos porque con If-None-Match el servidor ignora la fecha (RFC 9110 §13.1.3).
export function cabecerasCondicionales(copia: Copia): Record<string, string> {
  const ultima = copia.cabeceras['last-modified']
  if (ultima) return { 'If-Modified-Since': ultima }
  const etag = copia.cabeceras['etag']
  return etag ? { 'If-None-Match': etag } : {}
}

export function crearCopias(disco: Disco) {
  const { escribirEnDisco, leerDeDisco } = disco
  const copias = new Map<string, Copia>()

  function ponerEnMemoria(clave: string, copia: Copia): void {
    copias.delete(clave) // reinsertar mantiene el orden de inserción como orden de uso
    copias.set(clave, copia)
    while (copias.size > MAX_COPIAS) {
      const masVieja = copias.keys().next().value
      if (masVieja === undefined) break
      copias.delete(masVieja)
    }
  }

  /** Devuelve la copia aunque esté vencida: la degradación la usa. */
  function obtenerCopia(clave: string): Copia | null {
    const enMemoria = copias.get(clave)
    if (enMemoria) return enMemoria
    const deDisco = leerDeDisco(clave)
    if (deDisco) ponerEnMemoria(clave, deDisco)
    return deDisco
  }

  function guardarCopia(clave: string, copia: Copia): void {
    ponerEnMemoria(clave, copia)
    escribirEnDisco(clave, copia)
  }

  function refrescarCopia(clave: string, fecha: number, vence: number): Copia | null {
    const c = copias.get(clave)
    if (!c) return null
    c.fecha = fecha
    c.vence = vence
    escribirEnDisco(clave, c) // la fecha nueva también sobrevive al reinicio
    return c
  }

  /** Solo para pruebas: sin tocar el disco. */
  function limpiarCopias(): void {
    copias.clear()
  }

  function copiasGuardadas(): number {
    return copias.size
  }

  return { obtenerCopia, guardarCopia, refrescarCopia, limpiarCopias, copiasGuardadas }
}

export type Copias = ReturnType<typeof crearCopias>
