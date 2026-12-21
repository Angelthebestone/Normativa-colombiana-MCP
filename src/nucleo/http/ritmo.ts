import { PortalEnPausaError } from './errores.ts'

const CAPACIDAD = 1
const RELLENO_MS = 1000
export const ESPERA_MAXIMA_MS = 30_000
export const BLOQUEO_MAXIMO_MS = 60 * 60_000

export type Pausa = { readonly ms: number; readonly pedido: string }

export const pausa = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

type Cubo = { fichas: number; ultimo: number }
type Bloqueo = { readonly hasta: number; readonly pedido: string }

export function crearRitmo() {
  const cubos = new Map<string, Cubo>()
  const colas = new Map<string, Promise<unknown>>()
  const bloqueos = new Map<string, Bloqueo>()

  async function respetarBloqueo(host: string): Promise<void> {
    const bloqueo = bloqueos.get(host)
    if (!bloqueo) return
    const restante = bloqueo.hasta - Date.now()
    if (restante > ESPERA_MAXIMA_MS) throw new PortalEnPausaError(host, bloqueo.pedido, restante)
    if (restante > 0) await pausa(restante)
    if (bloqueos.get(host) === bloqueo) bloqueos.delete(host)
  }

  async function ficha(host: string): Promise<void> {
    await respetarBloqueo(host)
    const c = cubos.get(host) ?? { fichas: CAPACIDAD, ultimo: Date.now() }
    cubos.set(host, c)

    const ahora = Date.now()
    c.fichas = Math.min(CAPACIDAD, c.fichas + (ahora - c.ultimo) / RELLENO_MS)
    c.ultimo = ahora

    while (c.fichas < 1) {
      await pausa(Math.ceil((1 - c.fichas) * RELLENO_MS))
      const despues = Date.now()
      c.fichas = Math.min(CAPACIDAD, c.fichas + (despues - c.ultimo) / RELLENO_MS)
      c.ultimo = despues
    }
    c.fichas -= 1
  }

  async function enCola<T>(
    host: string,
    fn: (esperarTurno: () => Promise<void>) => Promise<T>,
  ): Promise<T> {
    const previa = colas.get(host) ?? Promise.resolve()
    const tarea = previa.then(async () => {
      await ficha(host)
      return fn(() => ficha(host))
    })
    colas.set(
      host,
      tarea.catch(() => {}),
    )
    return tarea
  }

  function bloquear(host: string, pausa: Pausa): void {
    const acotada = Number.isFinite(pausa.ms) ? Math.min(Math.max(0, pausa.ms), BLOQUEO_MAXIMO_MS) : BLOQUEO_MAXIMO_MS
    const hasta = Date.now() + acotada
    const previo = bloqueos.get(host)
    if (previo && previo.hasta >= hasta) return
    bloqueos.set(host, { hasta, pedido: pausa.pedido })
  }

  return { enCola, bloquear }
}

export type Ritmo = ReturnType<typeof crearRitmo>
