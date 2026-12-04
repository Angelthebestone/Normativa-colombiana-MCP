/** Cadena de filtros de un flujo (ISO 32000-1, §7.4). */
import type { PdfDiccionario } from '../tipos.ts'
import { ascii85, asciiHex } from './ascii.ts'
import { decodificarCcitt, type MapaBits } from './ccitt.ts'
import { flate } from './flate.ts'
import { lzw } from './lzw.ts'
import { predictorDe } from './predictor.ts'
import { runLength } from './runlength.ts'

const CONOCIDOS = new Set([
  'FlateDecode',
  'Fl',
  'LZWDecode',
  'LZW',
  'ASCIIHexDecode',
  'AHx',
  'ASCII85Decode',
  'A85',
  'RunLengthDecode',
  'RL',
  'Crypt',
])

/** Decodifica un flujo completo. `DCT`, `JPX` y `JBIG2` se sacan aparte: son imágenes. */
export function aplicarFiltros(
  datos: Uint8Array,
  filtros: ReadonlyArray<string>,
  parms: ReadonlyArray<PdfDiccionario | undefined>,
): Uint8Array {
  let salida = datos
  for (let i = 0; i < filtros.length; i++) {
    const filtro = filtros[i]!
    const p = parms[i]
    switch (filtro) {
      case 'FlateDecode':
      case 'Fl':
        salida = flate(salida, p ? predictorDe(p) : undefined)
        break
      case 'LZWDecode':
      case 'LZW': {
        const early = p?.campos.get('EarlyChange')
        const earlyChange = early?.clase === 'numero' ? early.valor : 1
        salida = lzw(salida, p ? predictorDe(p) : undefined, earlyChange)
        break
      }
      case 'ASCIIHexDecode':
      case 'AHx':
        salida = asciiHex(salida)
        break
      case 'ASCII85Decode':
      case 'A85':
        salida = ascii85(salida)
        break
      case 'RunLengthDecode':
      case 'RL':
        salida = runLength(salida)
        break
      case 'Crypt':
        break // ya descifrado al leer el flujo
      default:
        throw new Error(
          `El flujo usa el filtro /${filtro}, que no es de texto. Los filtros de imagen se leen en imagenes.ts; ` +
            `los desconocidos no se adivinan.`,
        )
    }
  }
  return salida
}

export function esFiltroDeTexto(filtro: string): boolean {
  return CONOCIDOS.has(filtro)
}

export type { MapaBits }
export { decodificarCcitt }
