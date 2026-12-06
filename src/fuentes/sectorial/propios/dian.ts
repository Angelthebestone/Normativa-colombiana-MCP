import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { listaJson } from '../../../nucleo/parse/json.ts'
import { conservar } from '../../../nucleo/cache/memoria.ts'
import { pedir } from '../../../nucleo/http/index.ts'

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

// Buscador siempre devuelve todo (~3 MB, ~20 s; max/top/limite/rows/pagina/start no limitan).
const TTL_CACHE = 30 * 60 * 1000
type Entrada = { valor: DocDian[]; expira: number }
// Cada lista pesa ~3 MB: se guardan pocas (medido el 2026-12-06).
const MAXIMO_LISTAS = 6
const cache = new Map<string, Entrada>()

export async function buscar(
  texto: string,
  limite = 15,
  desde = 0,
): Promise<{ total: number; items: DocDian[]; deCache?: boolean; caducada?: boolean; obsoleta?: boolean }> {
  const q = texto.trim()
  if (!q) {
    throw new ArgumentoInvalidoError(
      'La DIAN no permite listar sin palabras: indica palabras o numero para consultar su normograma.',
    )
  }

  const clave = q.toLowerCase()
  const guardado = cache.get(clave)
  if (guardado && Date.now() < guardado.expira) {
    return { total: guardado.valor.length, items: guardado.valor.slice(desde, desde + limite), deCache: true }
  }
  const vencida = guardado ? guardado.valor : null

  let r: { status: number; cuerpo: string }
  try {
    r = await pedir(`${BUSCADOR}?texto=${encodeURIComponent(q)}`, 90_000, 'application/json,*/*')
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
    conservar(cache, clave, { valor: [], expira: Date.now() + TTL_CACHE }, { entradas: MAXIMO_LISTAS })
    return { total: 0, items: [], caducada: Boolean(vencida) }
  }

  const items = listaJson<Crudo>(r.cuerpo, 'la respuesta del buscador de la DIAN')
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
    link: d.link ?? '',
    url: urlDocumento(d.link ?? ''),
  }))

  conservar(cache, clave, { valor: limpios, expira: Date.now() + TTL_CACHE }, { entradas: MAXIMO_LISTAS })
  return { total: limpios.length, items: limpios.slice(desde, desde + limite), caducada: Boolean(vencida) }
}
