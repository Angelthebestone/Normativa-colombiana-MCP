// Fallo de conexión abre a la primera; 5xx abre tras 3 fallos seguidos (60 s).
const DEGRADADO_MS = 60_000
const UMBRAL_FALLOS = 3
const SIN_CONEXION_MS = 5 * 60_000

export type Memoria = {
  readonly leer: () => ReadonlyMap<string, { readonly hasta: number; readonly causa: string }>
  readonly guardar: (vigentes: ReadonlyMap<string, { readonly hasta: number; readonly causa: string }>) => void
}
const sinMemoria: Memoria = { leer: () => new Map(), guardar: () => {} }

export type Fallo = { readonly tipo: 'sin_conexion' | 'respuesta_mala'; readonly causa: string }

type Breaker = { fallos: number; abierto: number; pausaMs: number; hasta: number | null; ultimo: string }

type EstadoHost =
  | { readonly degradado: false }
  | { readonly degradado: true; readonly fase: 'recien'; readonly pausaMs: number; readonly causa: string }
  | { readonly degradado: true; readonly fase: 'sigue'; readonly quedanMs: number; readonly causa: string }

const RECIEN_MS = 5_000
export function crearDisyuntor(memoria: Memoria = sinMemoria) {
  const breakers = new Map<string, Breaker>()
  for (const [host, { hasta, causa }] of memoria.leer()) {
    if (hasta > Date.now()) breakers.set(host, { fallos: 0, abierto: 0, pausaMs: 0, hasta, ultimo: causa })
  }

  function persistir(): void {
    const vigentes = new Map<string, { hasta: number; causa: string }>()
    for (const [host, b] of breakers) if (b.hasta !== null && b.hasta > Date.now()) vigentes.set(host, { hasta: b.hasta, causa: b.ultimo })
    memoria.guardar(vigentes)
  }

  function breaker(host: string): Breaker {
    let b = breakers.get(host)
    if (!b) {
      b = { fallos: 0, abierto: 0, pausaMs: 0, hasta: null, ultimo: '' }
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
    if (ahora - b.abierto < RECIEN_MS) return { degradado: true, fase: 'recien', pausaMs: b.pausaMs, causa: b.ultimo }
    return { degradado: true, fase: 'sigue', quedanMs: b.hasta - ahora, causa: b.ultimo }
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
      b.pausaMs = SIN_CONEXION_MS
      b.fallos = 0
      persistir()
      return
    }
    b.fallos += 1
    if (b.fallos >= UMBRAL_FALLOS) {
      b.hasta = ahora + DEGRADADO_MS
      b.abierto = ahora
      b.pausaMs = DEGRADADO_MS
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

// La pausa recién abierta se anuncia por su duración fija: lo que falta depende del reloj y no se repite igual.
export function errorDegradado(host: string, estado: Extract<EstadoHost, { degradado: true }>): Error {
  const { causa } = estado
  if (estado.fase === 'recien') {
    const quedan = Math.round(estado.pausaMs / 1000)
    return new Error(
      `La fuente ${host} quedó degradada: no respondió (${causa}). No se reintenta sola; las llamadas a ${host} ` +
        `se cortan ${quedan} s y pasado ese plazo se vuelve a llamar a la fuente.`,
    )
  }
  const quedan = Math.max(1, Math.round(estado.quedanMs / 1000))
  return new Error(
    `La fuente ${host} sigue degradada por ${causa}; quedan ${quedan} s de pausa y esta llamada no salió a la red ` +
      `(no se llamó a la fuente).`,
  )
}
