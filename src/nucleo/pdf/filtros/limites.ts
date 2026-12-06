/** Tope de salida de un filtro: 64 MB (el flujo real mayor mide 14,5 MB, 2026-12-05); se comprueba antes de reservar. */
import { PdfIlegibleError } from '../errores.ts'

export const TOPE_DESCOMPRIDO = 64 * 1024 * 1024

const MB = 1024 * 1024

export function errorDeTope(que: string): PdfIlegibleError {
  return new PdfIlegibleError(
    `${que} produce más de ${TOPE_DESCOMPRIDO / MB} MB al descomprimir: el flujo es una bomba de compresión`,
  )
}

/** Salida con crecimiento geométrico: un `number[]` de 64 MB ya ocupa ~512 MB. */
export class SalidaAcotada {
  private buffer: Uint8Array
  private largo = 0
  private readonly que: string

  constructor(que: string) {
    this.que = que
    this.buffer = new Uint8Array(1024)
  }

  private reservar(n: number): void {
    const total = this.largo + n
    if (total > TOPE_DESCOMPRIDO) throw errorDeTope(this.que)
    if (total <= this.buffer.length) return
    let capacidad = this.buffer.length
    while (capacidad < total) capacidad *= 2
    const nuevo = new Uint8Array(Math.min(capacidad, TOPE_DESCOMPRIDO))
    nuevo.set(this.buffer.subarray(0, this.largo))
    this.buffer = nuevo
  }

  escribir(bytes: Uint8Array): void {
    if (!bytes.length) return
    this.reservar(bytes.length)
    this.buffer.set(bytes, this.largo)
    this.largo += bytes.length
  }

  escribirByte(byte: number): void {
    this.reservar(1)
    this.buffer[this.largo] = byte & 0xff
    this.largo += 1
  }

  escribirRepetido(byte: number, veces: number): void {
    if (veces <= 0) return
    this.reservar(veces)
    this.buffer.fill(byte, this.largo, this.largo + veces)
    this.largo += veces
  }

  resultado(): Uint8Array {
    return this.buffer.subarray(0, this.largo)
  }
}
