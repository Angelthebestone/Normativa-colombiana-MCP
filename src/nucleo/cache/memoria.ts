export const HORA_MS = 3_600_000
export const TTL_BUSQUEDA_MS = HORA_MS

type Entrada<T> = { readonly valor: T; readonly vence: number; readonly peso: number }

/** Caché LRU acotada por entradas y, si se pide, por peso. */
export class Memoria<T> {
  readonly #entradas = new Map<string, Entrada<T>>()
  readonly #tope: { readonly entradas: number; readonly peso?: number; readonly medir?: (valor: T) => number }
  #peso = 0

  constructor(tope: { entradas: number; peso?: number; medir?: (valor: T) => number }) {
    this.#tope = tope
  }

  obtener(clave: string): T | undefined {
    const e = this.#entradas.get(clave)
    if (!e) return undefined
    this.#entradas.delete(clave)
    if (Date.now() > e.vence) {
      this.#peso -= e.peso
      return undefined
    }
    this.#entradas.set(clave, e)
    return e.valor
  }

  poner(clave: string, valor: T, ttlMs = Infinity): T {
    const { entradas, peso: maximo = Infinity, medir = () => 0 } = this.#tope
    const peso = medir(valor)
    this.#quitar(clave)
    if (peso > maximo) return valor
    this.#entradas.set(clave, { valor, vence: Date.now() + ttlMs, peso })
    this.#peso += peso
    for (const vieja of this.#entradas.keys()) {
      if ((this.#entradas.size <= entradas && this.#peso <= maximo) || vieja === clave) break
      this.#quitar(vieja)
    }
    return valor
  }

  /** Lo guardado bajo esas partes o lo que dé `pedir`; un fallo no se guarda. */
  async recordar(partes: ReadonlyArray<unknown>, ttlMs: number, pedir: () => Promise<T>): Promise<T> {
    const clave = JSON.stringify(partes)
    return this.obtener(clave) ?? this.poner(clave, await pedir(), ttlMs)
  }

  #quitar(clave: string): void {
    this.#peso -= this.#entradas.get(clave)?.peso ?? 0
    this.#entradas.delete(clave)
  }
}

/** `leer` con memoria de sus últimos resultados: cada tramo de un documento vuelve a pedir la misma página. */
export function recordando<T>(leer: (texto: string) => T, entradas = 8): (texto: string) => T {
  const leidos = new Memoria<T>({ entradas })
  return (texto) => leidos.obtener(texto) ?? leidos.poner(texto, leer(texto))
}
