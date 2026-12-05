type Entrada = { valor: unknown; vence: number }

export type Tope<T> = {
  readonly entradas: number
  /** Lo que ocupa cada valor, sumado para no pasar de `maximo`. */
  readonly porPeso?: { readonly maximo: number; readonly medir: (valor: T) => number } | undefined
}

// El Map en orden de inserción hace de LRU: se reinserta al usar y se poda el más viejo.
// Un valor que por sí solo pasa el tope no se guarda en memoria: desalojaría las entradas válidas y la
// caché quedaría por encima del tope. Quien lo necesita persistente lo escribe fuera (copias.ts, en disco).
// Cuesta O(entradas) por uso.
export function conservar<T>(guardadas: Map<string, T>, clave: string, valor: T, tope: Tope<T>): T {
  const { entradas, porPeso } = tope
  const pesoDe = (v: T): number => (porPeso ? porPeso.medir(v) : 0)
  if (porPeso && pesoDe(valor) > porPeso.maximo) {
    guardadas.delete(clave)
    return valor
  }
  guardadas.delete(clave)
  guardadas.set(clave, valor)
  let peso = 0
  if (porPeso) for (const v of guardadas.values()) peso += pesoDe(v)
  for (const [vieja, v] of guardadas) {
    if (guardadas.size <= entradas && (!porPeso || peso <= porPeso.maximo)) break
    if (vieja === clave) break
    guardadas.delete(vieja)
    peso -= pesoDe(v)
  }
  return valor
}

// Medido el 2026-12-05: la mayor búsqueda del Gestor guardada en las grabaciones ocupa 11,7 KB (32
// resultados); 128 entradas acotan la memoria a unos pocos MB y cubren una sesión larga.
const MAXIMO_ENTRADAS = 128
const TOPE: Tope<Entrada> = { entradas: MAXIMO_ENTRADAS }

export function crearMemoria() {
  const entradas = new Map<string, Entrada>()

  function obtener(clave: string): unknown | null {
    const e = entradas.get(clave)
    if (!e) return null
    if (Date.now() > e.vence) {
      entradas.delete(clave)
      return null
    }
    return conservar(entradas, clave, e, TOPE).valor
  }

  function poner(clave: string, valor: unknown, ttlMs: number): void {
    const ahora = Date.now()
    for (const [k, e] of entradas) if (ahora > e.vence) entradas.delete(k)
    conservar(entradas, clave, { valor, vence: ahora + ttlMs }, TOPE)
  }

  return { obtener, poner }
}
