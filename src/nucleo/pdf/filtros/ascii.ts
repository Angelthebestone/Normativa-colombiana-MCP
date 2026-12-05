/** ASCIIHexDecode y ASCII85Decode (ISO 32000-1, §7.4.2 y §7.4.3). */
import { PdfIlegibleError } from '../errores.ts'
import { SalidaAcotada } from './limites.ts'

const esBlanco = (b: number): boolean => b === 0x20 || b === 0x0a || b === 0x0d || b === 0x09 || b === 0x0c || b === 0

export function asciiHex(datos: Uint8Array): Uint8Array {
  const salida = new SalidaAcotada('ASCIIHexDecode')
  let nibbles = 0
  let alto = 0
  for (let i = 0; i < datos.length; i++) {
    const b = datos[i] ?? 0
    if (b === 0x3e) {
      // El nibble final antes de «>» también es un byte: se completa con 0 (§7.4.2).
      if (nibbles % 2 === 1) salida.escribirByte(alto << 4)
      return salida.resultado()
    }
    if (esBlanco(b)) continue
    if (!((b >= 0x30 && b <= 0x39) || (b >= 0x41 && b <= 0x46) || (b >= 0x61 && b <= 0x66))) {
      throw new PdfIlegibleError(`ASCIIHexDecode: «${String.fromCharCode(b)}» no es hexadecimal`)
    }
    const v = b <= 0x39 ? b - 0x30 : (b | 0x20) - 0x61 + 10
    if (nibbles % 2 === 0) {
      alto = v
    } else {
      salida.escribirByte((alto << 4) | v)
    }
    nibbles++
  }
  // Un número impar de dígitos se completa con 0 (§7.4.2).
  if (nibbles % 2 === 1) salida.escribirByte(alto << 4)
  return salida.resultado()
}

/** Base 85: grupos de cinco caracteres con el alfabeto «!»..«u», «z» para ceros y «~>» al final. */
export function ascii85(datos: Uint8Array): Uint8Array {
  const salida = new SalidaAcotada('ASCII85Decode')
  let grupo: number[] = []
  const cerrar = (): void => {
    if (!grupo.length) return
    const n = grupo.length
    while (grupo.length < 5) grupo.push(84)
    let valor = 0
    for (const c of grupo) valor = valor * 85 + c
    // Un grupo parcial de n caracteres produce n−1 bytes.
    for (let k = 0; k < n - 1; k++) salida.escribirByte((valor >>> (24 - 8 * k)) & 0xff)
    grupo = []
  }
  for (let i = 0; i < datos.length; i++) {
    const b = datos[i] ?? 0
    if (esBlanco(b)) continue
    if (b === 0x7e) {
      // «~>» cierra el flujo: el grupo parcial anterior codifica n−1 bytes y se
      // pierde si se retorna sin vaciarlo (§7.4.3).
      cerrar()
      return salida.resultado()
    }
    if (b === 0x7a && grupo.length === 0) {
      salida.escribirRepetido(0, 4)
      continue
    }
    if (b < 0x21 || b > 0x75) throw new PdfIlegibleError(`ASCII85Decode: byte ${b} fuera del alfabeto`)
    grupo.push(b - 0x21)
    if (grupo.length === 5) cerrar()
  }
  cerrar()
  return salida.resultado()
}
