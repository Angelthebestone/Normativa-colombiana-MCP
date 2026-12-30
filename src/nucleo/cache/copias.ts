import { sinTildes } from '../parse/texto.ts'
import { escribirEnDisco, leerDeDisco } from './disco.ts'
import { HORA_MS, Memoria, TTL_BUSQUEDA_MS } from './memoria.ts'

export type Copia = { readonly cuerpo: string; readonly status: number; readonly cabeceras: Record<string, string>; readonly fecha: number; readonly vence: number }

const DIA_MS = 24 * HORA_MS
const NO_ES_DOCUMENTO = /funajax|buscar|buscador|consulta|\bapi[-_/.]|\.ashx|search|\bq=|&texto=|\btermino=|\bpalabras=|\bdesde=|&page=|inforestrictor/i

const esDocumento = (url: string): boolean =>
  !NO_ES_DOCUMENTO.test(url) && (/^[^?#]*\.(?:html?|txt)(?:[?#]|$)/i.test(url) || /norma\.php\?i=\d+|\/compilacion\/docs\//i.test(url))

function identidadDe(url: string, muestra: string): { tipo: string; anio?: string } {
  const nombre = sinTildes(url.split(/[?#]/)[0]!.split('/').pop() ?? '').toLowerCase()
  const enUrl = /(ley|decreto|resolucion|acuerdo|circular)[-_]?\d{1,6}[-_]((?:19|20)\d{2})/.exec(nombre)
  if (enUrl) return { tipo: enUrl[1]!, anio: enUrl[2] }
  const titulo = /titulo-norma[^>]*>\s*([^<]{3,200})/i.exec(muestra)?.[1] ?? ''
  for (const texto of [titulo, muestra]) {
    const t = sinTildes(texto).toLowerCase()
    if (t.includes('constitucion politica')) return { tipo: 'constitucion' }
    const m = /(ley|decreto|resolucion|acuerdo|circular|acto legislativo)\s+\d{1,6}\s+de\s+((?:19|20)\d{2})/.exec(t)
    if (m) return { tipo: m[1]!, anio: m[2] }
  }
  return { tipo: '' }
}

// Cuanto más vieja la norma, menos cambia su página: de una hora la del año en curso a un mes la Constitución.
function ttlDeDocumento(url: string, cuerpo: string, ahora: number): number {
  const { tipo, anio } = identidadDe(url, cuerpo.slice(0, 8000))
  if (tipo === 'constitucion') return 30 * DIA_MS
  if (!anio) return 6 * HORA_MS
  const edad = new Date(ahora).getUTCFullYear() - Number(anio)
  if (edad === 0) return HORA_MS
  if (edad === 1) return 12 * HORA_MS
  return edad <= 4 ? 2 * DIA_MS : 7 * DIA_MS
}

// Las notas de un normograma viajan en `docs/js/<documento>.js` (9 MB en el Decreto 1625): se guardan y se revalidan siempre.
const NOTAS_DE_NORMOGRAMA = /\/docs\/js\/[^/?#]+\.js$/i

/** Cuánto vale la copia de una respuesta; `undefined` si no se guarda y `0` si se guarda para revalidarla. */
export function ttlDe(r: { url: string; esGet: boolean; contentType: string; cuerpo: string }, ahora: number): number | undefined {
  if (r.esGet && NOTAS_DE_NORMOGRAMA.test(r.url)) return 0
  // Los catálogos `?f=sitemap` de ArcGIS son XML y cada búsqueda de `datos` los volvía a pedir (medido el 2026-12-29); un POST XML es la respuesta de una sesión JSF y no se guarda.
  const esXml = r.esGet && /^(?:text|application)\/xml/i.test(r.contentType)
  if (!esXml && !/text\/html|application\/xhtml|text\/plain|json/i.test(r.contentType)) return undefined
  return r.esGet && esDocumento(r.url) ? ttlDeDocumento(r.url, r.cuerpo, ahora) : TTL_BUSQUEDA_MS
}

// Con 4 M se desalojaban páginas que la misma sesión volvía a pedir; el Decreto 1625 (6,5 M) sigue fuera.
const copias = new Memoria<Copia>({ entradas: 64, peso: 6_000_000, medir: (c) => c.cuerpo.length })

function esCopia(x: unknown): x is Copia {
  if (typeof x !== 'object' || x === null) return false
  const { cuerpo, status, fecha, vence, cabeceras } = x as Record<string, unknown>
  const numeros = [status, fecha, vence].every(Number.isFinite)
  return numeros && typeof cuerpo === 'string' && typeof cabeceras === 'object' && cabeceras !== null && Object.values(cabeceras).every((v) => typeof v === 'string')
}

export function obtenerCopia(clave: string): Copia | undefined {
  const enMemoria = copias.obtener(clave)
  if (enMemoria) return enMemoria
  const deDisco = leerDeDisco(clave, esCopia)
  return deDisco && copias.poner(clave, deDisco)
}

export function guardarCopia(clave: string, copia: Copia): void {
  copias.poner(clave, copia)
  escribirEnDisco(clave, copia)
}

export function cabecerasCondicionales({ cabeceras }: Copia): Record<string, string> {
  const { 'last-modified': ultima, etag } = cabeceras
  if (ultima) return { 'If-Modified-Since': ultima }
  return etag ? { 'If-None-Match': etag } : {}
}
