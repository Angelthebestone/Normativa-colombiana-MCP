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

export function crearMemoria() {
  const entradas = new Map<string, Entrada>()

  function obtener(clave: string): unknown | null {
    const e = entradas.get(clave)
    if (!e) return null
    if (Date.now() > e.vence) {
      entradas.delete(clave)
      return null
    }
    return e.valor
  }

  function poner(clave: string, valor: unknown, ttlMs: number): void {
    entradas.set(clave, { valor, vence: Date.now() + ttlMs })
  }

  return { obtener, poner }
}
