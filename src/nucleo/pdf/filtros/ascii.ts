/** ASCIIHexDecode y ASCII85Decode (ISO 32000-1, §7.4.2 y §7.4.3). */
import { PdfIlegibleError } from '../errores.ts'

const esBlanco = (b: number): boolean => b === 0x20 || b === 0x0a || b === 0x0d || b === 0x09 || b === 0x0c || b === 0

export function asciiHex(datos: Uint8Array): Uint8Array {
  const salida: number[] = []
  let nibbles = 0
  let alto = 0
  for (let i = 0; i < datos.length; i++) {
    const b = datos[i] ?? 0
    if (b === 0x3e) {
      // El nibble final antes de «>» también es un byte: se completa con 0 (§7.4.2).
      if (nibbles % 2 === 1) salida.push(alto << 4)
      return Uint8Array.from(salida)
    }
    if (esBlanco(b)) continue
    if (!((b >= 0x30 && b <= 0x39) || (b >= 0x41 && b <= 0x46) || (b >= 0x61 && b <= 0x66))) {
      throw new PdfIlegibleError(`ASCIIHexDecode: «${String.fromCharCode(b)}» no es hexadecimal`)
    }
    const v = b <= 0x39 ? b - 0x30 : (b | 0x20) - 0x61 + 10
    if (nibbles % 2 === 0) {
      alto = v
    } else {
      salida.push((alto << 4) | v)
    }
    nibbles++
  }
  // Un número impar de dígitos se completa con 0 (§7.4.2).
  if (nibbles % 2 === 1) salida.push(alto << 4)
  return Uint8Array.from(salida)
}

/** Base 85: grupos de cinco caracteres con el alfabeto «!»..«u», «z» para ceros y «~>» al final. */
export function ascii85(datos: Uint8Array): Uint8Array {
  const salida: number[] = []
  let grupo: number[] = []
  const cerrar = (): void => {
    if (!grupo.length) return
    const n = grupo.length
    while (grupo.length < 5) grupo.push(84)
    let valor = 0
    for (const c of grupo) valor = valor * 85 + c
    const bytes = [(valor >>> 24) & 0xff, (valor >>> 16) & 0xff, (valor >>> 8) & 0xff, valor & 0xff]
    // Un grupo parcial de n caracteres produce n−1 bytes.
    for (let k = 0; k < n - 1; k++) salida.push(bytes[k] ?? 0)
    grupo = []
  }
  for (let i = 0; i < datos.length; i++) {
    const b = datos[i] ?? 0
    if (esBlanco(b)) continue
    if (b === 0x7e) {
      // «~>» cierra el flujo: el grupo parcial anterior codifica n−1 bytes y se
      // pierde si se retorna sin vaciarlo (§7.4.3).
      cerrar()
      return Uint8Array.from(salida)
    }
    if (b === 0x7a && grupo.length === 0) {
      salida.push(0, 0, 0, 0)
      continue
    }
    if (b < 0x21 || b > 0x75) throw new PdfIlegibleError(`ASCII85Decode: byte ${b} fuera del alfabeto`)
    grupo.push(b - 0x21)
    if (grupo.length === 5) cerrar()
  }
  cerrar()
  return Uint8Array.from(salida)
}
