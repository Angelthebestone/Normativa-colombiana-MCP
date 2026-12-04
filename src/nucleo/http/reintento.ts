import type { Disyuntor } from './disyuntor.ts'
import { pausa, type Ritmo } from './ritmo.ts'
import type { Cruda } from './transporte.ts'

function esperaSugerida(cabecera: string): number {
  if (!cabecera) return 0
  const segundos = Number(cabecera)
  if (Number.isFinite(segundos)) return Math.max(0, segundos * 1000)
  const fecha = Date.parse(cabecera)
  return Number.isNaN(fecha) ? 0 : Math.max(0, fecha - Date.now())
}

const ESPERA_MAXIMA_MS = 30_000

export const pideCalma = (status: number): boolean => status === 429 || status === 503

export function crearReintento({ ritmo, disyuntor }: { ritmo: Ritmo; disyuntor: Disyuntor }) {
  const { enCola, vaciarCubo } = ritmo
  const { anotarFallo } = disyuntor

  // Espera Retry-After (o 2 s, tope 30 s) y vacía el cubo antes del segundo intento.
  async function conReintento(url: string, hacer: () => Promise<Cruda>): Promise<Cruda> {
    const host = new URL(url).host
    for (let intento = 0; ; intento++) {
      const r = await enCola(host, hacer)
      if (!pideCalma(r.status) || intento > 0) return r
      await pausa(Math.min(esperaSugerida(r.retryAfter) || 2000, ESPERA_MAXIMA_MS))
      vaciarCubo(host)
    }
  }

  function errorDeCalma(host: string, status: number): Error {
    anotarFallo(host, { tipo: 'respuesta_mala', causa: `HTTP ${status}` })
    return new Error(`El portal está limitando las consultas (${status}). Espera un momento y vuelve a intentarlo.`)
  }

  return { conReintento, errorDeCalma }
}

export type Reintento = ReturnType<typeof crearReintento>
