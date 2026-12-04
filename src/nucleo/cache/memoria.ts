type Entrada = { valor: unknown; vence: number }

export type Tope<T> = {
  readonly entradas: number
  /** Lo que ocupa cada valor, sumado para no pasar de `maximo`. */
  readonly porPeso?: { readonly maximo: number; readonly medir: (valor: T) => number } | undefined
}

// El Map en orden de inserción hace de LRU: se reinserta al usar y se poda el más viejo.
// El valor recién puesto no se poda ni aunque él solo pase el tope: la caché guarda lo más nuevo
// y así una página enorme no la vacía para quien la vuelve a pedir. Cuesta O(entradas) por uso.
export function conservar<T>(guardadas: Map<string, T>, clave: string, valor: T, tope: Tope<T>): T {
  guardadas.delete(clave)
  guardadas.set(clave, valor)
  const { entradas, porPeso } = tope
  let peso = 0
  if (porPeso) for (const v of guardadas.values()) peso += porPeso.medir(v)
  for (const [vieja, v] of guardadas) {
    if (guardadas.size <= entradas && (!porPeso || peso <= porPeso.maximo)) break
    if (vieja === clave) break
    guardadas.delete(vieja)
    if (porPeso) peso -= porPeso.medir(v)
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
