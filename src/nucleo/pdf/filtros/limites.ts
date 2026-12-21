import { PdfIlegibleError } from '../errores.ts'

const MB = 1024 * 1024
export const TOPE_DESCOMPRIDO = 64 * MB

export const errorDeTope = (que: string): PdfIlegibleError =>
  new PdfIlegibleError(`${que} produce más de ${TOPE_DESCOMPRIDO / MB} MB al descomprimir: el flujo es una bomba de compresión`)

/** Junta lo que va descomprimiendo un filtro y se niega a pasar del tope. */
export class SalidaAcotada {
  readonly #trozos: Uint8Array[] = []
  readonly #filtro: string
  #largo = 0
  constructor(filtro: string) {
    this.#filtro = filtro
  }

  escribir(bytes: Uint8Array): void {
    this.#largo += bytes.length
    if (this.#largo > TOPE_DESCOMPRIDO) throw errorDeTope(this.#filtro)
    this.#trozos.push(bytes)
  }

  resultado(): Uint8Array {
    return Buffer.concat(this.#trozos, this.#largo)
  }
}
