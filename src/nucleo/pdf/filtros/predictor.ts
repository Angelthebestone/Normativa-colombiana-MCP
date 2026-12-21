import { PdfIlegibleError } from '../errores.ts'
import { numeroEn, type Diccionario } from '../tipos.ts'
import { TOPE_DESCOMPRIDO } from './limites.ts'

function paeth(a: number, b: number, c: number): number {
  const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)]
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

/** Lo que cada filtro de PNG suma a un byte según el de la izquierda, el de arriba y el de arriba a la izquierda. */
const FILTROS_PNG: ReadonlyArray<(izq: number, arriba: number, esquina: number) => number> = [() => 0, (izq) => izq, (_, arriba) => arriba, (izq, arriba) => (izq + arriba) >> 1, paeth]

function deshacerPng(datos: Uint8Array, paso: number, porFila: number): Uint8Array {
  const filas = Math.floor(datos.length / (porFila + 1))
  const salida = new Uint8Array(filas * porFila)
  for (let y = 0; y < filas; y++) {
    const origen = y * (porFila + 1)
    const destino = y * porFila
    const sumando = FILTROS_PNG[datos[origen]!] ?? paeth
    for (let i = 0; i < porFila; i++) {
      const arriba = y ? salida[destino + i - porFila]! : 0
      const izq = i >= paso ? salida[destino + i - paso]! : 0
      const esquina = y && i >= paso ? salida[destino + i - porFila - paso]! : 0
      salida[destino + i] = datos[origen + 1 + i]! + sumando(izq, arriba, esquina)
    }
  }
  return salida
}

function deshacerTiff(datos: Uint8Array, paso: number, porFila: number): Uint8Array {
  const salida = Uint8Array.from(datos)
  for (let y = 0; y + porFila <= salida.length; y += porFila) {
    for (let i = y + paso; i < y + porFila; i++) salida[i]! += salida[i - paso]!
  }
  return salida
}

/** Deshace la predicción de filas que declara /DecodeParms, si declara alguna. */
export function sinPredictor(datos: Uint8Array, parms: Diccionario | undefined): Uint8Array {
  const predictor = numeroEn(parms, 'Predictor', 1)
  if (predictor === 1) return datos
  const medida = { Columns: numeroEn(parms, 'Columns', 1), Colors: numeroEn(parms, 'Colors', 1), BitsPerComponent: numeroEn(parms, 'BitsPerComponent', 8) }
  for (const [clave, valor] of Object.entries(medida)) {
    if (!Number.isInteger(valor) || valor < 1) throw new PdfIlegibleError(`/DecodeParms: ${clave}=${valor} no es un entero positivo`)
  }
  const { Columns: columnas, Colors: colores, BitsPerComponent: bits } = medida
  const porFila = Math.ceil((columnas * colores * bits) / 8)
  if (!(porFila <= TOPE_DESCOMPRIDO)) {
    throw new PdfIlegibleError(
      `/DecodeParms: una fila de ${columnas} columnas × ${colores} colores × ${bits} bits pide ${porFila} bytes, más de los ${TOPE_DESCOMPRIDO / (1024 * 1024)} MB que se decodifican`,
    )
  }
  const paso = Math.max(1, Math.ceil((colores * bits) / 8))
  if (predictor >= 10 && predictor <= 15) return deshacerPng(datos, paso, porFila)
  if (predictor !== 2) throw new PdfIlegibleError(`predictor ${predictor} desconocido`)
  if (bits !== 8 && bits !== 16) throw new PdfIlegibleError(`el predictor TIFF con ${bits} bits por componente no está soportado`)
  return deshacerTiff(datos, paso, porFila)
}
