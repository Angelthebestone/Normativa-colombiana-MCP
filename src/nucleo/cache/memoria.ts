type Entrada = { valor: unknown; vence: number }

// El Map en orden de inserción hace de LRU: se reinserta al usar y se poda el más viejo.
export function conservar<T>(guardadas: Map<string, T>, clave: string, valor: T, maximo: number): T {
  guardadas.delete(clave)
  guardadas.set(clave, valor)
  const masVieja = guardadas.keys().next().value
  if (guardadas.size > maximo && masVieja !== undefined) guardadas.delete(masVieja)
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
