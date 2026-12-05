/**
 * Tope de lo que un filtro puede producir al descomprimir. Un flujo de 100 KB
 * expande a gigabytes (bomba de compresión) y el servidor se queda sin memoria
 * antes de que el portal llegue a responder: el tope se comprueba antes de
 * reservar, no después de fallar.
 *
 * Medido el 2026-12-05 sobre el corpus de `scripts/diferencial-pdf.ts`: el flujo
 * que más descomprime son 14,5 MB (supertransporte-9596.pdf) y el PDF mayor son
 * 24,9 MB (anh-res-0614-2026.pdf). 64 MB es el mismo tope con el que la red corta
 * una descarga (`TOPE_BINARIO`), así que deja 4,4 veces de margen sobre el mayor
 * flujo real y nunca deja pasar más que un fichero entero ya aceptado.
 */
import { PdfIlegibleError } from '../errores.ts'

export const TOPE_DESCOMPRIDO = 64 * 1024 * 1024

const MB = 1024 * 1024

export function errorDeTope(que: string): PdfIlegibleError {
  return new PdfIlegibleError(
    `${que} produce más de ${TOPE_DESCOMPRIDO / MB} MB al descomprimir: el flujo es una bomba de compresión`,
  )
}

/**
 * Salida de un filtro con tope y crecimiento geométrico. Un `number[]` de 64 MB
 * ya ocupa ~512 MB y agota la memoria *antes* de llegar al tope, así que el
 * buffer se escribe como bytes y se comprueba el tamaño al reservar.
 */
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

  /** Para decodificadores que producen byte a byte: un `number[]` de 64 MB ya ocupa ~512 MB. */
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
