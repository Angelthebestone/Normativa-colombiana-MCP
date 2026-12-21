import type { Disyuntor, Fallo } from './disyuntor.ts'
import { PortalEnPausaError } from './errores.ts'
import { BLOQUEO_MAXIMO_MS, ESPERA_MAXIMA_MS, pausa, type Pausa, type Ritmo } from './ritmo.ts'
import { ConexionNoAceptada, RespuestaNoCompletada, TopeExcedido, type Cruda } from './transporte.ts'

export function falloDe(e: unknown): Fallo | undefined {
  const causa = e instanceof Error ? e.message : String(e)
  if (e instanceof RespuestaNoCompletada) return { tipo: 'respuesta_mala', causa }
  if (e instanceof TopeExcedido || e instanceof PortalEnPausaError) return undefined
  return { tipo: 'sin_conexion', causa }
}

const SEGUNDOS_EN_MS = 1_000
const ESPERA_POR_DEFECTO: Pausa = { ms: 2_000, pedido: 'una pausa de 2 s' }

function esperaDe(cabecera: string): Pausa | null {
  if (!cabecera) return null
  const segundos = Number(cabecera)
  if (Number.isFinite(segundos)) return pausaDe(segundos, cabecera)
  const fecha = Date.parse(cabecera)
  return Number.isNaN(fecha) ? null : pausaDe(Math.max(0, (fecha - Date.now()) / SEGUNDOS_EN_MS), cabecera)
}

function pausaDe(segundos: number, cabecera: string): Pausa {
  const ms = segundos * SEGUNDOS_EN_MS
  if (ms <= BLOQUEO_MAXIMO_MS) return { ms: Math.max(0, ms), pedido: `una pausa de ${Math.ceil(Math.max(0, segundos))} s` }
  return {
    ms: BLOQUEO_MAXIMO_MS,
    pedido:
      `una pausa mayor de la que se admite esperar (Retry-After: «${cabecera}»); el host queda bloqueado ` +
      `${BLOQUEO_MAXIMO_MS / 60_000} min como máximo`,
  }
}

export const pideCalma = (status: number): boolean => status === 429 || status === 503

const CODIGOS_DE_CONEXION: ReadonlySet<string> = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENOTFOUND',
])

const esFalloDeConexion = (e: unknown): boolean => {
  if (e instanceof RespuestaNoCompletada) return false
  return (
    e instanceof ConexionNoAceptada ||
    (e instanceof Error && 'code' in e && CODIGOS_DE_CONEXION.has(String(e.code)))
  )
}

export function crearReintento({ ritmo, disyuntor }: { ritmo: Ritmo; disyuntor: Disyuntor }) {
  const { enCola, bloquear } = ritmo
  const { anotarFallo } = disyuntor

  async function conReintento(url: string, hacer: () => Promise<Cruda>): Promise<Cruda> {
    const host = new URL(url).host
    return enCola(host, async (esperarTurno) => {
      for (let intento = 0; ; intento++) {
        let r: Cruda
        try {
          r = await hacer()
        } catch (e) {
          if (intento > 0 || !esFalloDeConexion(e)) throw e
          await esperarTurno()
          continue
        }
        if (!pideCalma(r.status)) return r
        const pedido = esperaDe(r.retryAfter) ?? ESPERA_POR_DEFECTO
        bloquear(host, pedido)
        if (intento > 0 || pedido.ms > ESPERA_MAXIMA_MS) return r
        await pausa(pedido.ms)
        await esperarTurno()
      }
    })
  }

    function errorDeCalma(host: string, status: number, retryAfter: string): Error {
    anotarFallo(host, { tipo: 'respuesta_mala', causa: `HTTP ${status}` })
    const pedido = esperaDe(retryAfter)
    const plazo = pedido === null || pedido.ms === 0 ? '' : ` Pidió ${pedido.pedido}.`
    return new Error(
      `El portal está limitando las consultas (${status}).${plazo} No se envió otra petición antes de ese plazo.`,
    )
  }

  return { conReintento, errorDeCalma }
}

export type Reintento = ReturnType<typeof crearReintento>
