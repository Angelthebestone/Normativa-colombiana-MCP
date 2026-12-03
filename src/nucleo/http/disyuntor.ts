// Tres fallos seguidos (red o 5xx) degradan el host 60 s: las llamadas de ese tramo
// ni tocan la red. Uno que no acepta la conexión no va a aceptar la siguiente y
// abre a la primera; uno que responde mal puede ser un tropiezo y necesita tres.
const DEGRADADO_MS = 60_000
const UMBRAL_FALLOS = 3

export type Fallo = { readonly tipo: 'sin_conexion' | 'respuesta_mala'; readonly causa: string }

type Breaker = { fallos: number; desde: number; hasta: number | null; ultimo: string }
export function crearDisyuntor() {
  const breakers = new Map<string, Breaker>()

  function breaker(host: string): Breaker {
    let b = breakers.get(host)
    if (!b) {
      b = { fallos: 0, desde: Date.now(), hasta: null, ultimo: '' }
      breakers.set(host, b)
    }
    return b
  }

  function estadoDe(host: string): { degradado: boolean; reintentaEnMs?: number; causa?: string } {
    const b = breaker(host)
    const ahora = Date.now()
    if (b.hasta !== null && ahora >= b.hasta) {
      b.fallos = 0
      b.desde = ahora
      b.hasta = null
    }
    return b.hasta === null ? { degradado: false } : { degradado: true, reintentaEnMs: b.hasta - ahora, causa: b.ultimo }
  }

  function anotarFallo(host: string, { tipo, causa }: Fallo): void {
    const b = breaker(host)
    const ahora = Date.now()
    if (b.hasta !== null && ahora >= b.hasta) {
      b.fallos = 0
      b.desde = ahora
      b.hasta = null
    }
    b.fallos += tipo === 'sin_conexion' ? UMBRAL_FALLOS : 1
    b.ultimo = causa
    if (b.fallos >= UMBRAL_FALLOS) {
      b.hasta = ahora + DEGRADADO_MS
      b.fallos = 0
    }
  }

  function restablecer(host: string): void {
    breakers.delete(host)
  }

  return { estadoDe, anotarFallo, restablecer }
}

export type Disyuntor = ReturnType<typeof crearDisyuntor>

// Distingue la pausa recién armada de la que sigue en curso, y no promete un
// reintento que nadie hace: pasada la pausa vuelve la siguiente llamada.
export function errorDegradado(host: string, reintentaEnMs: number, causa: string): Error {
  const quedan = Math.max(1, Math.round(reintentaEnMs / 1000))
  if (reintentaEnMs > DEGRADADO_MS - 5_000) {
    return new Error(
      `La fuente ${host} quedó degradada: no respondió (${causa}). No se reintenta sola; las llamadas a ${host} ` +
        `se cortan ${quedan} s y pasado ese plazo se vuelve a llamar a la fuente.`,
    )
  }
  return new Error(
    `La fuente ${host} sigue degradada por ${causa}; quedan ${quedan} s de pausa y esta llamada no salió a la red ` +
      `(no se llamó a la fuente).`,
  )
}
