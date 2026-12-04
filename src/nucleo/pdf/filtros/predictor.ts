/**
 * Predictor de Flate y LZW (ISO 32000-1, tabla 10): PNG (10–15) y TIFF (2).
 * Sin él, los flujos de texto con columnas salen desplazados y el PDF «se lee»
 * con basura, que es peor que no leerlo.
 */
import { PdfIlegibleError } from '../errores.ts'
import { numeroEn, type PdfDiccionario } from '../tipos.ts'

export type Predictor = {
  readonly predictor: number
  readonly colors: number
  readonly bits: number
  readonly columns: number
}

export const SIN_PREDICTOR: Predictor = { predictor: 1, colors: 1, bits: 8, columns: 1 }

export function predictorDe(dict: PdfDiccionario): Predictor {
  return {
    predictor: numeroEn(dict, 'Predictor', 1),
    colors: numeroEn(dict, 'Colors', 1),
    bits: numeroEn(dict, 'BitsPerComponent', 8),
    columns: numeroEn(dict, 'Columns', 1),
  }
}

const paeth = (a: number, b: number, c: number): number => {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

/** Deshace el filtro por filas del predictor PNG (los cinco tipos de la RFC 2083). */
function deshacerPng(datos: Uint8Array, p: Predictor): Uint8Array {
  const porFila = Math.ceil((p.columns * p.colors * p.bits) / 8)
  const bpp = Math.max(1, Math.ceil((p.colors * p.bits) / 8))
  const filas = Math.floor(datos.length / (porFila + 1))
  const salida = new Uint8Array(filas * porFila)
  let anterior = new Uint8Array(porFila)
  for (let y = 0; y < filas; y++) {
    const origen = y * (porFila + 1)
    const filtro = datos[origen] ?? 0
    const fila = datos.subarray(origen + 1, origen + 1 + porFila)
    const actual = new Uint8Array(porFila)
    for (let i = 0; i < porFila; i++) {
      const x = fila[i] ?? 0
      const izq = i >= bpp ? (actual[i - bpp] ?? 0) : 0
      const arriba = anterior[i] ?? 0
      const arribaIzq = i >= bpp ? (anterior[i - bpp] ?? 0) : 0
      actual[i] =
        filtro === 0
          ? x
          : filtro === 1
            ? (x + izq) & 0xff
            : filtro === 2
              ? (x + arriba) & 0xff
              : filtro === 3
                ? (x + ((izq + arriba) >> 1)) & 0xff
                : (x + paeth(izq, arriba, arribaIzq)) & 0xff
    }
    salida.set(actual, y * porFila)
    anterior = actual
  }
  return salida
}

/** Predictor TIFF: diferencia horizontal por componente dentro de cada fila. */
function deshacerTiff(datos: Uint8Array, p: Predictor): Uint8Array {
  const porFila = Math.ceil((p.columns * p.colors * p.bits) / 8)
  const bytesPorComponente = p.bits / 8
  if (bytesPorComponente !== 1 && bytesPorComponente !== 2) {
    throw new PdfIlegibleError(`el predictor TIFF con ${p.bits} bits por componente no está soportado`)
  }
  const salida = Uint8Array.from(datos)
  for (let y = 0; y + porFila <= salida.length; y += porFila) {
    for (let i = p.colors * bytesPorComponente; i < porFila; i++) {
      const anterior = salida[y + i - p.colors * bytesPorComponente] ?? 0
      salida[y + i] = ((salida[y + i] ?? 0) + anterior) & 0xff
    }
  }
  return salida
}

export function aplicarPredictor(datos: Uint8Array, p: Predictor): Uint8Array {
  if (p.predictor === 1) return datos
  if (p.predictor === 2) return deshacerTiff(datos, p)
  if (p.predictor >= 10 && p.predictor <= 15) return deshacerPng(datos, p)
  throw new PdfIlegibleError(`predictor ${p.predictor} desconocido`)
}
