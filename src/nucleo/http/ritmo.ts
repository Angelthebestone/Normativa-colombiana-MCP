import { anotarFallo } from './disyuntor.ts'
import { ConexionNoAceptada, RespuestaNoCompletada, type Cruda } from './transporte.ts'

// Una petición por segundo y por host, sin ráfaga y de una en una.
const CAPACIDAD = 1
const RELLENO_MS = 1000
const ESPERA_MAXIMA_MS = 30_000
const BLOQUEO_MAXIMO_MS = 60 * 60_000
const CODIGOS_DE_CONEXION: ReadonlySet<string> = new Set(['ECONNREFUSED', 'ECONNRESET', 'EHOSTUNREACH', 'ENETUNREACH', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND'])

type Pausa = { readonly ms: number; readonly pedido: string }
type Host = { fichas: number; ultimo: number; cola: Promise<unknown>; bloqueo?: { readonly hasta: number; readonly pedido: string } }

export class PortalEnPausaError extends Error {
  override readonly name = 'PortalEnPausaError'
  constructor(host: string, pedido: string, restanteMs: number) {
    super(`La fuente ${host} pidió ${pedido}; quedan ${Math.ceil(restanteMs / 1000)} s y no se envió la petición para no incumplirla.`)
  }
}

const hosts = new Map<string, Host>()
const dormir = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

function deHost(host: string): Host {
  let h = hosts.get(host)
  if (!h) hosts.set(host, (h = { fichas: CAPACIDAD, ultimo: Date.now(), cola: Promise.resolve() }))
  return h
}

function rellenar(h: Host): void {
  const ahora = Date.now()
  h.fichas = Math.min(CAPACIDAD, h.fichas + (ahora - h.ultimo) / RELLENO_MS)
  h.ultimo = ahora
}

async function esperarTurno(host: string, h: Host): Promise<void> {
  const { bloqueo } = h
  if (bloqueo) {
    const restante = bloqueo.hasta - Date.now()
    if (restante > ESPERA_MAXIMA_MS) throw new PortalEnPausaError(host, bloqueo.pedido, restante)
    if (restante > 0) await dormir(restante)
    if (h.bloqueo === bloqueo) h.bloqueo = undefined
  }
  for (rellenar(h); h.fichas < 1; rellenar(h)) await dormir(Math.ceil((1 - h.fichas) * RELLENO_MS))
  h.fichas -= 1
}

export const pideCalma = (status: number): boolean => status === 429 || status === 503

function pausaPedida(cabecera: string): Pausa | undefined {
  const fecha = Date.parse(cabecera)
  const segundos = Number.isFinite(Number(cabecera)) ? Number(cabecera) : (fecha - Date.now()) / 1000
  if (!cabecera || Number.isNaN(segundos)) return undefined
  const ms = Math.max(0, segundos * 1000)
  if (ms <= BLOQUEO_MAXIMO_MS) return { ms, pedido: `una pausa de ${Math.ceil(ms / 1000)} s` }
  const pedido = `una pausa mayor de la que se admite esperar (Retry-After: «${cabecera}»); el host queda bloqueado ${BLOQUEO_MAXIMO_MS / 60_000} min como máximo`
  return { ms: BLOQUEO_MAXIMO_MS, pedido }
}

export function errorDeCalma(host: string, { status, retryAfter }: Cruda): Error {
  anotarFallo(host, { tipo: 'respuesta_mala', causa: `HTTP ${status}` })
  const pedida = pausaPedida(retryAfter)
  return new Error(`El portal está limitando las consultas (${status}).${pedida?.ms ? ` Pidió ${pedida.pedido}.` : ''} No se envió otra petición antes de ese plazo.`)
}

const esFalloDeConexion = (e: unknown): boolean =>
  !(e instanceof RespuestaNoCompletada) && (e instanceof ConexionNoAceptada || (e instanceof Error && 'code' in e && CODIGOS_DE_CONEXION.has(String(e.code))))

async function conReintento(host: string, h: Host, hacer: () => Promise<Cruda>): Promise<Cruda> {
  for (let ultimo = false; ; ultimo = true) {
    await esperarTurno(host, h)
    let r: Cruda
    try {
      r = await hacer()
    } catch (e) {
      if (ultimo || !esFalloDeConexion(e)) throw e
      continue
    }
    if (!pideCalma(r.status)) return r
    const { ms, pedido } = pausaPedida(r.retryAfter) ?? { ms: 2_000, pedido: 'una pausa de 2 s' }
    const hasta = Date.now() + ms
    if (!h.bloqueo || h.bloqueo.hasta < hasta) h.bloqueo = { hasta, pedido }
    if (ultimo || ms > ESPERA_MAXIMA_MS) return r
  }
}

/** Espera el turno del host y repite una sola vez lo que no llegó a conectar o pidió una pausa corta. */
export function enTurno(host: string, hacer: () => Promise<Cruda>): Promise<Cruda> {
  const h = deHost(host)
  const tarea = h.cola.then(() => conReintento(host, h, hacer))
  h.cola = tarea.catch(() => {})
  return tarea
}
