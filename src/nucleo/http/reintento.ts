import type { Disyuntor } from './disyuntor.ts'
import { pausa, type Ritmo } from './ritmo.ts'
import type { Cruda } from './transporte.ts'

// Se espera Retry-After dentro de la llamada hasta este plazo; más allá se bloquea el host y se dice cuánto pidió.
const ESPERA_MAXIMA_MS = 30_000
const ESPERA_POR_DEFECTO_MS = 2_000

// `null` es «no hay cabecera utilizable» (no es lo mismo que un 0 explícito, que autoriza reintentar ya).
function esperaDe(cabecera: string): number | null {
  if (!cabecera) return null
  const segundos = Number(cabecera)
  if (Number.isFinite(segundos)) return Math.max(0, segundos * 1000)
  const fecha = Date.parse(cabecera)
  return Number.isNaN(fecha) ? null : Math.max(0, fecha - Date.now())
}

export const pideCalma = (status: number): boolean => status === 429 || status === 503

export function crearReintento({ ritmo, disyuntor }: { ritmo: Ritmo; disyuntor: Disyuntor }) {
  const { enCola, bloquear } = ritmo
  const { anotarFallo } = disyuntor

  async function conReintento(url: string, hacer: () => Promise<Cruda>): Promise<Cruda> {
    const host = new URL(url).host
    return enCola(host, async (esperarTurno) => {
      for (let intento = 0; ; intento++) {
        const r = await hacer()
        if (!pideCalma(r.status)) return r
        const espera = esperaDe(r.retryAfter) ?? ESPERA_POR_DEFECTO_MS
        // La pausa vale para todas las peticiones al host, no solo para esta, y se anota dentro de la reserva.
        bloquear(host, espera)
        // Un segundo 429/503 vuelve tal cual: reintentarlo alargaría la pausa sin cambiar la respuesta;
        // uno mayor que el plazo se devuelve para no recortarlo en silencio (el host queda bloqueado).
        if (intento > 0 || espera > ESPERA_MAXIMA_MS) return r
        await pausa(espera)
        await esperarTurno()
      }
    })
  }

  function errorDeCalma(host: string, status: number, retryAfter: string): Error {
    anotarFallo(host, { tipo: 'respuesta_mala', causa: `HTTP ${status}` })
    const espera = esperaDe(retryAfter)
    const plazo = espera === null || espera === 0 ? '' : ` Pidió esperar ${Math.ceil(espera / 1000)} s.`
    return new Error(
      `El portal está limitando las consultas (${status}).${plazo} No se envió otra petición antes de ese plazo.`,
    )
  }

  return { conReintento, errorDeCalma }
}

export type Reintento = ReturnType<typeof crearReintento>
