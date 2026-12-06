type Entrada = { valor: unknown; vence: number }

export type Tope<T> = {
  readonly entradas: number
  readonly porPeso?: { readonly maximo: number; readonly medir: (valor: T) => number } | undefined
}

// El Map en orden de inserción hace de LRU (reinsertar al usar); un valor mayor que el tope no se guarda en memoria.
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

// Medido el 2026-12-05: la mayor búsqueda del Gestor son 11,7 KB; 128 entradas acotan la memoria a pocos MB.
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
