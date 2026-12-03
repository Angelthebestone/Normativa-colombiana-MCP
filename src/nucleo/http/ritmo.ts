import { MODO_RED } from './grabacion.ts'

// Ningún portal declara Crawl-delay: 1/s sostenido por dominio es criterio propio,
// sin ráfaga, porque con varios clientes la ráfaga se repite por cubo. Lo que
// impide apilar carga sobre un servicio público es serializar por dominio.
const CAPACIDAD = 1
const RELLENO_MS = 1000

export const pausa = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

type Cubo = { fichas: number; ultimo: number }

export function crearRitmo() {
  const cubos = new Map<string, Cubo>()
  const colas = new Map<string, Promise<unknown>>()

  async function ficha(host: string): Promise<void> {
    const c = cubos.get(host) ?? { fichas: CAPACIDAD, ultimo: Date.now() }
    cubos.set(host, c)

    const ahora = Date.now()
    c.fichas = Math.min(CAPACIDAD, c.fichas + (ahora - c.ultimo) / RELLENO_MS)
    c.ultimo = ahora

    if (c.fichas < 1) {
      await pausa((1 - c.fichas) * RELLENO_MS)
      c.fichas = 1
      c.ultimo = Date.now()
    }
    c.fichas -= 1
  }

  // Salidas de la cola, para que las pruebas midan el espaciado sin tocar la red.
  const despegues = new Map<string, number[]>()

  function ritmoPorDominio(host: string): number[] {
    return [...(despegues.get(host) ?? [])]
  }

  // Nunca dos peticiones simultáneas al mismo sitio: cada una espera su ficha.
  async function enCola<T>(host: string, fn: () => Promise<T>): Promise<T> {
    if (MODO_RED.tipo === 'reproducir') return fn()
    const previa = colas.get(host) ?? Promise.resolve()
    const tarea = previa.then(async () => {
      await ficha(host)
      despegues.set(host, [...(despegues.get(host) ?? []), Date.now()])
      return fn()
    })
    colas.set(
      host,
      tarea.catch(() => {}),
    )
    return tarea
  }

  function vaciarCubo(host: string): void {
    cubos.set(host, { fichas: 0, ultimo: Date.now() })
  }

  return { enCola, ritmoPorDominio, vaciarCubo }
}

export type Ritmo = ReturnType<typeof crearRitmo>
