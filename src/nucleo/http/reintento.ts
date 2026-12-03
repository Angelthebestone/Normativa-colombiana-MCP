import type { Disyuntor } from './disyuntor.ts'
import { pausa, type Ritmo } from './ritmo.ts'
import type { Cruda } from './transporte.ts'

/** `Retry-After` puede venir en segundos o como fecha HTTP. */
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

  // Se le hace caso al portal en vez de insistir al mismo ritmo: una espera
  // (Retry-After, o 2 s si no la da, con techo de 30 s), el cubo vaciado y un
  // segundo intento. La última respuesta puede seguir siendo 429/503.
  async function conReintento(url: string, hacer: () => Promise<Cruda>, conCopia = false): Promise<Cruda> {
    const host = new URL(url).host
    for (let intento = 0; ; intento++) {
      const t0 = Date.now()
      const r = await enCola(host, hacer)
      if (process.env['MEDIR_RED']) {
        process.stderr.write(
          `${JSON.stringify({ red: Date.now() - t0, host, url, status: r.status, bytes: r.datos.length, copia: conCopia, ts: new Date().toISOString() })}\n`,
        )
      }
      if (!pideCalma(r.status) || intento > 0) return r
      await pausa(Math.min(esperaSugerida(r.retryAfter) || 2000, ESPERA_MAXIMA_MS))
      vaciarCubo(host)
    }
  }

  // Un host que limita no está sano: tres seguidos lo pausan como un 5xx.
  function errorDeCalma(host: string, status: number): Error {
    anotarFallo(host, { tipo: 'respuesta_mala', causa: `HTTP ${status}` })
    return new Error(`El portal está limitando las consultas (${status}). Espera un momento y vuelve a intentarlo.`)
  }

  return { conReintento, errorDeCalma }
}

export type Reintento = ReturnType<typeof crearReintento>
