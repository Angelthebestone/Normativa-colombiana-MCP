/** RunLengthDecode (ISO 32000-1, §7.4.5). */
export function runLength(datos: Uint8Array): Uint8Array {
  const salida: number[] = []
  let i = 0
  while (i < datos.length) {
    const control = datos[i] ?? 128
    i++
    if (control === 128) break
    if (control < 128) {
      for (let k = 0; k <= control && i < datos.length; k++) salida.push(datos[i++] ?? 0)
    } else {
      const byte = datos[i++] ?? 0
      for (let k = 0; k < 257 - control; k++) salida.push(byte)
    }
  }
  return Uint8Array.from(salida)
}
