// Tres fallos seguidos (red o 5xx) degradan el host 60 s: las llamadas de ese tramo
// ni tocan la red. Uno que no acepta la conexión no va a aceptar la siguiente y
// abre a la primera; uno que responde mal puede ser un tropiezo y necesita tres.
const DEGRADADO_MS = 60_000
const UMBRAL_FALLOS = 3
// Un portal sin conexión sigue así minutos, no segundos: el veredicto se guarda en
// disco para que un proceso nuevo no vuelva a esperar el plazo entero.
const SIN_CONEXION_MS = 5 * 60_000

/** Dónde sobrevive el veredicto «sin conexión» entre procesos. */
export type Memoria = {
  readonly leer: () => ReadonlyMap<string, { readonly hasta: number; readonly causa: string }>
  readonly guardar: (vigentes: ReadonlyMap<string, { readonly hasta: number; readonly causa: string }>) => void
}
const sinMemoria: Memoria = { leer: () => new Map(), guardar: () => {} }

export type Fallo = { readonly tipo: 'sin_conexion' | 'respuesta_mala'; readonly causa: string }

type Breaker = { fallos: number; abierto: number; hasta: number | null; ultimo: string }

export type EstadoHost =
  | { readonly degradado: false }
  | { readonly degradado: true; readonly reintentaEnMs: number; readonly causa: string; readonly recien: boolean }

const RECIEN_MS = 5_000
export function crearDisyuntor(memoria: Memoria = sinMemoria) {
  const breakers = new Map<string, Breaker>()
  for (const [host, { hasta, causa }] of memoria.leer()) {
    if (hasta > Date.now()) breakers.set(host, { fallos: 0, abierto: 0, hasta, ultimo: causa })
  }

  function persistir(): void {
    const vigentes = new Map<string, { hasta: number; causa: string }>()
    for (const [host, b] of breakers) if (b.hasta !== null && b.hasta > Date.now()) vigentes.set(host, { hasta: b.hasta, causa: b.ultimo })
    memoria.guardar(vigentes)
  }

  function breaker(host: string): Breaker {
    let b = breakers.get(host)
    if (!b) {
      b = { fallos: 0, abierto: 0, hasta: null, ultimo: '' }
      breakers.set(host, b)
    }
    return b
  }

  function estadoDe(host: string): EstadoHost {
    const b = breaker(host)
    const ahora = Date.now()
    if (b.hasta !== null && ahora >= b.hasta) {
      b.fallos = 0
      b.hasta = null
    }
    if (b.hasta === null) return { degradado: false }
    return { degradado: true, reintentaEnMs: b.hasta - ahora, causa: b.ultimo, recien: ahora - b.abierto < RECIEN_MS }
  }

  function anotarFallo(host: string, { tipo, causa }: Fallo): void {
    const b = breaker(host)
    const ahora = Date.now()
    if (b.hasta !== null && ahora >= b.hasta) {
      b.fallos = 0
      b.hasta = null
    }
    b.ultimo = causa
    if (tipo === 'sin_conexion') {
      b.hasta = ahora + SIN_CONEXION_MS
      b.abierto = ahora
      b.fallos = 0
      persistir()
      return
    }
    b.fallos += 1
    if (b.fallos >= UMBRAL_FALLOS) {
      b.hasta = ahora + DEGRADADO_MS
      b.abierto = ahora
      b.fallos = 0
    }
  }

  function restablecer(host: string): void {
    const estaba = breakers.get(host)?.hasta
    breakers.delete(host)
    if (estaba) persistir()
  }

  return { estadoDe, anotarFallo, restablecer }
}

export type Disyuntor = ReturnType<typeof crearDisyuntor>

// Distingue la pausa recién armada de la que sigue en curso, y no promete un
// reintento que nadie hace: pasada la pausa vuelve la siguiente llamada.
export function errorDegradado(host: string, { reintentaEnMs, causa, recien }: Extract<EstadoHost, { degradado: true }>): Error {
  const quedan = Math.max(1, Math.round(reintentaEnMs / 1000))
  if (recien) {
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
