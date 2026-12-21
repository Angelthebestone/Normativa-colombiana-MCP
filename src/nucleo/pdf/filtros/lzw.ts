import { PdfIlegibleError } from '../errores.ts'
import { SalidaAcotada } from './limites.ts'

const LIMPIEZA = 256
const FIN = 257
const BITS_MINIMOS = 9
const BITS_MAXIMOS = 12
const LITERALES = Array.from({ length: 256 }, (_, i) => Uint8Array.of(i))

export function lzw(datos: Uint8Array, cambioTemprano: number): Uint8Array {
  const salida = new SalidaAcotada('LZWDecode')
  let tabla: Uint8Array[] = []
  let anterior: Uint8Array | undefined
  let [ancho, acumulado, disponibles] = [BITS_MINIMOS, 0, 0]
  for (const byte of datos) {
    acumulado = ((acumulado << 8) | byte) & 0xfffff
    disponibles += 8
    if (disponibles < ancho) continue
    disponibles -= ancho
    const codigo = (acumulado >> disponibles) & ((1 << ancho) - 1)
    if (codigo === FIN) break
    if (codigo === LIMPIEZA) {
      ;[tabla, ancho, anterior] = [[], BITS_MINIMOS, undefined]
      continue
    }
    const nuevo = codigo - FIN - 1
    const conocida = codigo < LIMPIEZA ? LITERALES[codigo] : tabla[nuevo]
    if (!conocida && (nuevo !== tabla.length || !anterior)) throw new PdfIlegibleError(`LZWDecode: código ${codigo} fuera de la tabla`)
    const siguiente = anterior && Buffer.concat([anterior, (conocida ?? anterior).subarray(0, 1)])
    const secuencia = conocida ?? siguiente!
    salida.escribir(secuencia)
    if (siguiente && tabla.length + FIN + 1 < 1 << BITS_MAXIMOS) {
      tabla.push(siguiente)
      if (tabla.length + FIN + 1 + cambioTemprano >= 1 << ancho && ancho < BITS_MAXIMOS) ancho++
    }
    anterior = secuencia
  }
  return salida.resultado()
}
