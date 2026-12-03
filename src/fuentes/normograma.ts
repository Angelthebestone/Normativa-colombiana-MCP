import { CanarioError } from '../nucleo/parse/errores.ts'
import { pedir } from '../nucleo/http.ts'

// prueba-dian porque producción da 404/500; el cert no cubre www.normograma.info.
const BUSCADOR = 'https://normograma.info/prueba-dian/buscador/Buscar.ashx'
const DOCS = 'https://normograma.dian.gov.co/dian/compilacion/docs'

export type DocDian = {
  nombre: string
  epigrafe: string
  entidad: string
  tipo: string
  anio: string
  numero: string
  extracto: string
  link: string
  url: string
}

const limpio = (s: unknown): string =>
  typeof s === 'string'
    ? s
        .replace(/<[^>]+>/g, '')
        .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
        .replace(/&amp;/g, '&')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    : ''

type Crudo = {
  nombre?: string
  texto?: string
  link?: string
  entidad?: string
  epigrafe?: string
  tipo?: string
  year?: string
  numero?: string
}

export const urlDocumento = (link: string): string => `${DOCS}/${link.replace(/^\/+/, '')}`

// El buscador siempre devuelve todo (~3 MB, ~20 s; probados max/top/limite/rows/pagina/start) y no admite tope.
// TTL 30 min para no congelar normas nuevas; si la red cae al refrescar, sirve la caché obsoleta rotulada.
const TTL_CACHE = 30 * 60 * 1000
type Entrada = { valor: DocDian[]; expira: number }
const cache = new Map<string, Entrada>()

export async function buscar(
  texto: string,
  limite = 15,
  desde = 0,
  deps: {
    pedir?: (url: string, timeout?: number, accept?: string) => Promise<{ status: number; cuerpo: string }>
    ahora?: () => number
  } = {},
): Promise<{ total: number; items: DocDian[]; deCache?: boolean; caducada?: boolean; obsoleta?: boolean }> {
  const pedirBusqueda = deps.pedir ?? pedir
  const ahora = deps.ahora ?? Date.now
  const q = texto.trim()
  if (!q) throw new Error('Indica un término para buscar en el normograma de la DIAN.')

  const clave = q.toLowerCase()
  const guardado = cache.get(clave)
  if (guardado && ahora() < guardado.expira) {
    return { total: guardado.valor.length, items: guardado.valor.slice(desde, desde + limite), deCache: true }
  }
  const vencida = guardado ? guardado.valor : null

  let r: { status: number; cuerpo: string }
  try {
    r = await pedirBusqueda(`${BUSCADOR}?texto=${encodeURIComponent(q)}`, 90_000, 'application/json,*/*')
  } catch (e) {
    if (vencida) {
      return { total: vencida.length, items: vencida.slice(desde, desde + limite), deCache: true, caducada: true, obsoleta: true }
    }
    throw e
  }
  if (r.status !== 200) {
    if (vencida) {
      return { total: vencida.length, items: vencida.slice(desde, desde + limite), deCache: true, caducada: true, obsoleta: true }
    }
    throw new CanarioError(`el buscador de la DIAN respondió ${r.status}`)
  }

  // Sin resultados el backend devuelve HTTP 200 con texto plano, no JSON.
  if (/no se encontraron resultados/i.test(r.cuerpo)) {
    cache.set(clave, { valor: [], expira: ahora() + TTL_CACHE })
    return { total: 0, items: [], caducada: Boolean(vencida) }
  }

  let j: unknown
  try {
    j = JSON.parse(r.cuerpo)
  } catch {
    throw new CanarioError('el buscador de la DIAN no devolvió JSON')
  }
  if (!Array.isArray(j)) throw new CanarioError('la respuesta del buscador de la DIAN no es una lista')
  const items = j as Crudo[]
  if (items.length && !(items[0]?.nombre && items[0]?.link)) {
    throw new CanarioError('los resultados de la DIAN ya no traen nombre y link')
  }

  const limpios: DocDian[] = items.map((d) => ({
    nombre: limpio(d.nombre),
    epigrafe: limpio(d.epigrafe),
    entidad: limpio(d.entidad),
    tipo: limpio(d.tipo),
    anio: limpio(d.year),
    numero: limpio(d.numero),
    extracto: limpio(d.texto),
    link: d.link ?? '',
    url: urlDocumento(d.link ?? ''),
  }))

  cache.set(clave, { valor: limpios, expira: ahora() + TTL_CACHE })
  return { total: limpios.length, items: limpios.slice(desde, desde + limite), caducada: Boolean(vencida) }
}
