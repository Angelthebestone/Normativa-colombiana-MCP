// Medido el 2026-09-24: el Gestor no publica ETag/Last-Modified y el ETag de IIS cambia por nodo en la Corte.

import type { Disco } from './disco.ts'
import { conservar, type Tope } from './memoria.ts'
import type { Copia } from './tipos.ts'

type PoliticaCopia = 'documento' | 'busqueda' | 'ninguna'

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

// Medido el 2026-12-04: 33 entradas retenían 17,19 MB y cuatro cuerpos 13,4 MB; con solo el tope de
// entradas, 64 cuerpos del caso malo pasan de 32 MB. V8 guarda en dos bytes los caracteres fuera de
// Latin-1, así que 4 M de caracteres son ≈8 MB de heap.
const MAX_COPIAS = 64
const MAXIMO_CARACTERES = 4_000_000
// Lo desalojado sigue en disco si hay CACHE_DIR, así que no sube el ritmo de peticiones; con
// CACHE_DIR=off solo se pierde la copia en memoria y ese cuerpo se vuelve a pedir.
const TOPE: Tope<Copia> = {
  entradas: MAX_COPIAS,
  porPeso: { maximo: MAXIMO_CARACTERES, medir: (c) => c.cuerpo.length },
}

// Medido el 2026-09-24: If-Modified-Since va primero (Supersalud da 304) porque con If-None-Match ignora fecha (RFC 9110 §13.1.3).
export function cabecerasCondicionales(copia: Copia): Record<string, string> {
  const ultima = copia.cabeceras['last-modified']
  if (ultima) return { 'If-Modified-Since': ultima }
  const etag = copia.cabeceras['etag']
  return etag ? { 'If-None-Match': etag } : {}
}

export function crearCopias(disco: Disco) {
  const { escribirEnDisco, leerDeDisco } = disco
  const copias = new Map<string, Copia>()

  const ponerEnMemoria = (clave: string, copia: Copia): void => {
    conservar(copias, clave, copia, TOPE)
  }

  function obtenerCopia(clave: string): Copia | null {
    const enMemoria = copias.get(clave)
    if (enMemoria) return conservar(copias, clave, enMemoria, TOPE)
    const deDisco = leerDeDisco(clave)
    if (deDisco) ponerEnMemoria(clave, deDisco)
    return deDisco
  }

  function guardarCopia(clave: string, copia: Copia): void {
    ponerEnMemoria(clave, copia)
    escribirEnDisco(clave, copia)
  }

  function refrescarCopia(clave: string, fecha: number, vence: number): Copia | null {
    // Pudo desalojarse de memoria mientras se esperaba el 304: la copia sigue en disco y su fecha
    // nueva también tiene que sobrevivir al reinicio.
    const previa = copias.get(clave) ?? leerDeDisco(clave)
    if (!previa) return null
    const actualizada = { ...previa, fecha, vence }
    ponerEnMemoria(clave, actualizada)
    escribirEnDisco(clave, actualizada) // la fecha nueva también sobrevive al reinicio
    return actualizada
  }

  return { obtenerCopia, guardarCopia, refrescarCopia }
}

export type Copias = ReturnType<typeof crearCopias>
