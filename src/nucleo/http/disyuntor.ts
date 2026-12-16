// Fallo de conexión abre tras el único reintento (reintento.ts); 5xx abre tras 3 fallos seguidos (60 s).
const DEGRADADO_MS = 60_000
const UMBRAL_FALLOS = 3
const SIN_CONEXION_MS = 5 * 60_000

export type Memoria = {
  readonly leer: () => ReadonlyMap<string, { readonly hasta: number; readonly causa: string }>
  readonly guardar: (vigentes: ReadonlyMap<string, { readonly hasta: number; readonly causa: string }>) => void
}
const sinMemoria: Memoria = { leer: () => new Map(), guardar: () => {} }

export type Fallo = { readonly tipo: 'sin_conexion' | 'respuesta_mala'; readonly causa: string }

type Breaker = { fallos: number; pausaMs: number; hasta: number | null; ultimo: string }

type EstadoHost =
  | { readonly degradado: false }
  | { readonly degradado: true; readonly pausaMs: number; readonly causa: string }

export function crearDisyuntor(memoria: Memoria = sinMemoria) {
  const breakers = new Map<string, Breaker>()
  for (const [host, { hasta, causa }] of memoria.leer()) {
    if (hasta > Date.now()) breakers.set(host, { fallos: 0, pausaMs: SIN_CONEXION_MS, hasta, ultimo: causa })
  }

  function persistir(): void {
    const vigentes = new Map<string, { hasta: number; causa: string }>()
    for (const [host, b] of breakers) {
      // El fichero es el de fallos de conexión: una pausa de 60 s por 5xx no debe revivir como 300 s.
      if (b.pausaMs !== SIN_CONEXION_MS) continue
      if (b.hasta !== null && b.hasta > Date.now()) vigentes.set(host, { hasta: b.hasta, causa: b.ultimo })
    }
    memoria.guardar(vigentes)
  }

  function breaker(host: string): Breaker {
    let b = breakers.get(host)
    if (!b) {
      b = { fallos: 0, pausaMs: 0, hasta: null, ultimo: '' }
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
    return { degradado: true, pausaMs: b.pausaMs, causa: b.ultimo }
  }

  function anotarFallo(host: string, { tipo, causa }: Fallo): void {
    const b = breaker(host)
    const ahora = Date.now()
    if (b.hasta !== null && ahora >= b.hasta) {
      b.fallos = 0
      b.hasta = null
    }
    // Una respuesta mala no acorta una pausa por «sin conexión» (300 s, persistida) que sigue abierta.
    if (tipo === 'respuesta_mala' && b.hasta !== null && b.pausaMs === SIN_CONEXION_MS) return
    b.ultimo = causa
    if (tipo === 'sin_conexion') {
      b.hasta = ahora + SIN_CONEXION_MS
      b.pausaMs = SIN_CONEXION_MS
      b.fallos = 0
      persistir()
      return
    }
    b.fallos += 1
    if (b.fallos >= UMBRAL_FALLOS) {
      b.hasta = ahora + DEGRADADO_MS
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

// Se anuncia la pausa fija y no lo que falta: eso depende del reloj y la misma llamada respondería distinto.
export function errorDegradado(host: string, { pausaMs, causa }: Extract<EstadoHost, { degradado: true }>): Error {
  return new Error(
    `La fuente ${host} está degradada: no respondió (${causa}). Sus llamadas se cortan ${pausaMs / 1000} s desde ese fallo ` +
      `y esta no salió a la red; pasado el plazo se vuelve a llamar a la fuente.`,
  )
}
