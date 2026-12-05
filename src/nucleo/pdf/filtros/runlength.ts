/** RunLengthDecode (ISO 32000-1, §7.4.5). */
import { SalidaAcotada } from './limites.ts'

export function runLength(datos: Uint8Array): Uint8Array {
  const salida = new SalidaAcotada('RunLengthDecode')
  let i = 0
  while (i < datos.length) {
    const control = datos[i] ?? 128
    i++
    if (control === 128) break
    if (control < 128) {
      const largo = Math.min(control + 1, datos.length - i)
      salida.escribir(datos.subarray(i, i + largo))
      i += largo
    } else {
      salida.escribirRepetido(datos[i++] ?? 0, 257 - control)
    }
  }
  return salida.resultado()
}
