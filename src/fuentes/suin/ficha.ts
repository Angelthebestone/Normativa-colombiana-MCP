import { conservar } from '../../nucleo/cache/memoria.ts'
import { TTL_BUSQUEDA_MS } from '../../nucleo/cache/index.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'
import { pedirJson } from '../../nucleo/http/index.ts'
import { COLECCIONES, INDICE, type RespuestaFichas } from './elasticsearch.ts'
import { claveSuin, enlaceSuin } from './enlace.ts'

// id es visualizacion (el clásico): el id del índice nuevo difiere en 1 para 619 leyes.
export type Ficha = {
  id: string
  tipo: string
  subtipo: string
  numero: string
  anio: string
  epigrafe: string
  estado: string
  entidad: string
  url: string
}

export function fichasDe(json: RespuestaFichas | null | undefined): Ficha[] {
  const hits = json?.hits?.hits
  if (!Array.isArray(hits)) throw new CanarioError('el índice de fichas de SUIN no trae hits.hits')
  return hits
    .map((h) => h._source ?? {})
    .filter((d) => (d.visualizacion ?? d.id) != null && d.tipo && d.numero && d.anio)
    .map((d) => {
      const id = String(d.visualizacion ?? d.id)
      return {
        id,
        tipo: String(d.tipo).toUpperCase(),
        subtipo: String(d.subtipo ?? '').toUpperCase(),
        numero: String(d.numero),
        anio: String(d.anio),
        epigrafe: (d.epigrafe ?? '').replace(/\s+/g, ' ').trim(),
        estado: (d.estado ?? '').trim(),
        entidad: (d.entidad ?? '').trim(),
        url: enlaceSuin(id),
      }
    })
}

// Corte corto: la ficha es complemento y un portal caído tardaba ~21 s por ETIMEDOUT.
const PLAZO_MS = 8_000

export async function fichasPorNumero(
  numero: string,
  anio: string | undefined,
  deps: { pedirJson?: (url: string, cuerpo: unknown) => Promise<RespuestaFichas> } = {},
): Promise<Ficha[]> {
  const json = await (deps.pedirJson ?? ((u, c) => pedirJson<RespuestaFichas>(u, c, PLAZO_MS)))(INDICE, {
    size: anio ? 20 : 50,
    query: {
      bool: {
        filter: [
          { term: { configid: COLECCIONES.normas } },
          { term: { 'numero.keyword': sinCeros(numero) } },
          ...(anio ? [{ term: { 'anio.keyword': anio } }] : []),
        ],
      },
    },
  })
  return fichasDe(json)
}

export type EstadoFicha =
  | { ok: true; ficha: Ficha }
  | {
      ok: false
      razon: 'ficha-caida' | 'no-consta'
      detalle?: string
    }

const MAXIMO_FICHAS = 256
const cacheFichas = new Map<string, { estado: EstadoFicha; ts: number }>()
const TTL_FICHA = 30 * 60 * 1000

const normalizaTipo = (s: string): string => sinTildes(s).toUpperCase().replace(/\s+/g, ' ').trim()

const sinCeros = (n: string): string => (/^\d+$/.test(n) ? String(Number(n)) : n)

// "Decreto" casa con subtipo DECRETO LEY (comparten numeración anual); "Ley" no.
export function esLaPedida(f: Ficha, tipo: string, numero: string, anio: string): boolean {
  const pedido = normalizaTipo(tipo)
  const tipoOk = pedido === f.tipo || pedido === normalizaTipo(f.subtipo) || pedido.startsWith(`${f.tipo} `)
  return tipoOk && sinCeros(f.numero) === sinCeros(numero) && f.anio === anio
}

export async function ficha(
  tipo: string,
  numero: string,
  anio: string,
  deps: { pedirJson?: (url: string, cuerpo: unknown) => Promise<RespuestaFichas> } = {},
): Promise<EstadoFicha> {
  const clave = claveSuin(tipo, numero, anio)
  const cache = cacheFichas.get(clave)
  if (cache && Date.now() - cache.ts < (cache.estado.ok ? TTL_FICHA : TTL_BUSQUEDA_MS)) return cache.estado

  let fichas: Ficha[]
  try {
    fichas = await fichasPorNumero(numero, anio, deps)
  } catch (e) {
    return { ok: false, razon: 'ficha-caida', detalle: (e as Error).message }
  }
  const f = fichas.find((x) => esLaPedida(x, tipo, numero, anio))
  const estado: EstadoFicha = f ? { ok: true, ficha: f } : { ok: false, razon: 'no-consta' }
  conservar(cacheFichas, clave, { estado, ts: Date.now() }, { entradas: MAXIMO_FICHAS })
  return estado
}

