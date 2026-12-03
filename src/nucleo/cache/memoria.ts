type Entrada = { valor: unknown; vence: number }

export function crearMemoria() {
  const entradas = new Map<string, Entrada>()

  /** Barrido perezoso: la entrada vencida se borra al tocarla. */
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

export type Memoria = ReturnType<typeof crearMemoria>

export { TTL_BUSQUEDA_MS } from './copias.ts'
