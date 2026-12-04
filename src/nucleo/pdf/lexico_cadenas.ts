/** Cadenas literales, hexadecimales y nombres de PDF (ISO 32000-1, §7.3.4–7.3.5). */
import { PdfIlegibleError } from './errores.ts'

const VISTA = new WeakMap<Uint8Array, Buffer>()

const comoBuffer = (bytes: Uint8Array): Buffer => {
  let v = VISTA.get(bytes)
  if (!v) {
    v = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    VISTA.set(bytes, v)
  }
  return v
}

const esBlanco = (b: number): boolean => b === 0x20 || b === 0x0a || b === 0x0d || b === 0x09 || b === 0x0c || b === 0
const esRegular = (b: number): boolean =>
  b >= 0 && !esBlanco(b) && b !== 0x28 && b !== 0x29 && b !== 0x3c && b !== 0x3e && b !== 0x5b && b !== 0x5d && b !== 0x7b && b !== 0x7d && b !== 0x2f && b !== 0x25
const esHex = (b: number): boolean => (b >= 0x30 && b <= 0x39) || (b >= 0x41 && b <= 0x46) || (b >= 0x61 && b <= 0x66)

export type Trozo = { readonly bytes: Uint8Array; readonly fin: number }

function octal(bytes: Uint8Array, pos: number, primero: number): { valor: number; fin: number } {
  let valor = primero - 0x30
  let i = pos
  for (let k = 0; k < 2; k++) {
    const b = bytes[i] ?? -1
    if (b < 0x30 || b > 0x37) break
    valor = valor * 8 + (b - 0x30)
    i++
  }
  return { valor: valor & 0xff, fin: i }
}

/** Cadena `( … )` con escapes, paréntesis anidados y CR/CRLF del contenido como \n. */
export function leerCadenaLiteral(bytes: Uint8Array, inicio: number): Trozo {
  if (bytes[inicio] !== 0x28) throw new PdfIlegibleError(`esperaba «(» en la posición ${inicio}`)
  let pos = inicio + 1
  const salida: number[] = []
  let nivel = 1
  while (pos < bytes.length) {
    const b = bytes[pos] ?? 0
    pos++
    if (b === 0x5c) {
      const esc = bytes[pos] ?? -1
      pos++
      switch (esc) {
        case 0x6e: salida.push(0x0a); break
        case 0x72: salida.push(0x0d); break
        case 0x74: salida.push(0x09); break
        case 0x62: salida.push(0x08); break
        case 0x66: salida.push(0x0c); break
        case 0x0d:
          if (bytes[pos] === 0x0a) pos++
          break
        case 0x0a:
        case -1:
          break
        default:
          if (esc >= 0x30 && esc <= 0x37) {
            const r = octal(bytes, pos, esc)
            salida.push(r.valor)
            pos = r.fin
          } else {
            salida.push(esc)
          }
      }
      continue
    }
    if (b === 0x28) nivel++
    if (b === 0x29) {
      nivel--
      if (nivel === 0) return { bytes: Uint8Array.from(salida), fin: pos }
    }
    // Un fin de línea dentro de la cadena es un solo \n (tabla 3 de la especificación).
    if (b === 0x0d) {
      if (bytes[pos] === 0x0a) pos++
      salida.push(0x0a)
      continue
    }
    salida.push(b)
  }
  throw new PdfIlegibleError('una cadena literal no se cierra antes del final del fichero')
}

export function leerCadenaHex(bytes: Uint8Array, inicio: number): Trozo {
  if (bytes[inicio] !== 0x3c) throw new PdfIlegibleError(`esperaba «<» en la posición ${inicio}`)
  let pos = inicio + 1
  let nibbles = 0
  let alto = 0
  const salida: number[] = []
  for (;;) {
    const b = bytes[pos]
    if (b === undefined) throw new PdfIlegibleError('una cadena hexadecimal no se cierra antes del final del fichero')
    pos++
    if (b === 0x3e) return { bytes: Uint8Array.from(salida), fin: pos }
    if (esBlanco(b)) continue
    if (!esHex(b)) throw new PdfIlegibleError(`«${String.fromCharCode(b)}» no es un dígito hexadecimal`)
    const v = b <= 0x39 ? b - 0x30 : (b | 0x20) - 0x61 + 10
    if (nibbles % 2 === 0) alto = v
    else salida.push((alto << 4) | v)
    nibbles++
  }
}

export function leerNombre(bytes: Uint8Array, inicio: number): { nombre: string; fin: number } {
  if (bytes[inicio] !== 0x2f) throw new PdfIlegibleError(`esperaba un nombre en la posición ${inicio}`)
  const vista = comoBuffer(bytes)
  let pos = inicio + 1
  let texto = ''
  while (pos < bytes.length && esRegular(bytes[pos] ?? -1)) {
    const b = bytes[pos] ?? 0
    if (b === 0x23 && esHex(bytes[pos + 1] ?? -1) && esHex(bytes[pos + 2] ?? -1)) {
      texto += String.fromCharCode(Number.parseInt(vista.toString('latin1', pos + 1, pos + 3), 16))
      pos += 3
      continue
    }
    texto += String.fromCharCode(b)
    pos++
  }
  return { nombre: texto, fin: pos }
}
