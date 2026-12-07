import { PortalEnPausaError } from './errores.ts'

// Sin Crawl-delay declarado: 1/s sostenido por dominio, serializado sin ráfaga.
const CAPACIDAD = 1
const RELLENO_MS = 1000
// Una pausa mayor que esto no se duerme dentro de una llamada: se bloquea el host y la respuesta lo dice.
export const ESPERA_MAXIMA_MS = 30_000
// Techo del bloqueo por host: sin él, `Retry-After: 1e306` o una fecha del año 2999 bloqueaban hasta reiniciar el proceso.
export const BLOQUEO_MAXIMO_MS = 60 * 60_000

/** Lo que pide un `Retry-After`: la espera ya acotada y cómo contarlo en el error. */
export type Pausa = { readonly ms: number; readonly pedido: string }

export const pausa = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

type Cubo = { fichas: number; ultimo: number }
type Bloqueo = { readonly hasta: number; readonly pedido: string }

export function crearRitmo() {
  const cubos = new Map<string, Cubo>()
  const colas = new Map<string, Promise<unknown>>()
  // Un 429/503 con Retry-After frena al host entero, no solo a quien recibió la respuesta.
  const bloqueos = new Map<string, Bloqueo>()

  async function respetarBloqueo(host: string): Promise<void> {
    const bloqueo = bloqueos.get(host)
    if (!bloqueo) return
    const restante = bloqueo.hasta - Date.now()
    if (restante > ESPERA_MAXIMA_MS) throw new PortalEnPausaError(host, bloqueo.pedido, restante)
    if (restante > 0) await pausa(restante)
    // Otra respuesta pudo alargar la pausa mientras se esperaba: solo se borra la que se cumplió.
    if (bloqueos.get(host) === bloqueo) bloqueos.delete(host)
  }

  async function ficha(host: string): Promise<void> {
    await respetarBloqueo(host)
    const c = cubos.get(host) ?? { fichas: CAPACIDAD, ultimo: Date.now() }
    cubos.set(host, c)

    const ahora = Date.now()
    c.fichas = Math.min(CAPACIDAD, c.fichas + (ahora - c.ultimo) / RELLENO_MS)
    c.ultimo = ahora

    // setTimeout puede despertar antes de tiempo (medido el 2026-12-06 en Windows: intervalos de 999,71 ms): se vuelve a medir con el reloj
    // y se espera lo que falte, así el espaciado mínimo se cumple y no depende del temporizador.
    while (c.fichas < 1) {
      await pausa(Math.ceil((1 - c.fichas) * RELLENO_MS))
      const despues = Date.now()
      c.fichas = Math.min(CAPACIDAD, c.fichas + (despues - c.ultimo) / RELLENO_MS)
      c.ultimo = despues
    }
    c.fichas -= 1
  }

  // El reintento va dentro de la misma reserva: mientras se espera Retry-After nadie más del host sale.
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

  // Se llama dentro de la reserva, antes de soltarla: así la siguiente petición del host ya la encuentra.
  function bloquear(host: string, pausa: Pausa): void {
    // El tope se aplica también aquí: ningún valor de fuera puede dejar `hasta` en Infinity ni en NaN.
    const acotada = Number.isFinite(pausa.ms) ? Math.min(Math.max(0, pausa.ms), BLOQUEO_MAXIMO_MS) : BLOQUEO_MAXIMO_MS
    const hasta = Date.now() + acotada
    const previo = bloqueos.get(host)
    // Dos avisos seguidos: manda la pausa que vence más tarde.
    if (previo && previo.hasta >= hasta) return
    bloqueos.set(host, { hasta, pedido: pausa.pedido })
  }

  return { enCola, bloquear }
}

export type Ritmo = ReturnType<typeof crearRitmo>
