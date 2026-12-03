/** Valores genéricos con TTL en memoria: búsquedas y consultas por número. */

type Entrada = { valor: unknown; vence: number }

/** Valores con TTL de una instancia de caché: no se comparten entre instancias. */
export function crearMemoria() {
  const entradas = new Map<string, Entrada>()

  /**
   * Valor fresco para `clave`, o null si no está o expiró (barrido perezoso:
   * la entrada vencida se borra al tocarla y la próxima llamada la recalcula).
   */
  function obtener(clave: string): unknown | null {
    const e = entradas.get(clave)
    if (!e) return null
    if (Date.now() > e.vence) {
      entradas.delete(clave)
      return null
    }
    return e.valor
  }

  /** Guarda `valor` bajo `clave` hasta `ttlMs` milisegundos desde ahora. */
  function poner(clave: string, valor: unknown, ttlMs: number): void {
    entradas.set(clave, { valor, vence: Date.now() + ttlMs })
  }

  return { obtener, poner }
}

export type Memoria = ReturnType<typeof crearMemoria>

export { TTL_BUSQUEDA_MS } from './copias.ts'
