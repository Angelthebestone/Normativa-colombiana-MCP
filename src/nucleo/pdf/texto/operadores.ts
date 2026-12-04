/**
 * Tokenizador de flujos de contenido (ISO 32000-1, §7.8.2): operandos y
 * operadores. Salta las imágenes en línea (`BI … ID … EI`) enteras: sus bytes
 * no son operadores y confundirlos rompe el texto de la página.
 */
import { Lector } from '../lexico.ts'
import type { PdfObjeto } from '../tipos.ts'

export type TokenContenido =
  | { readonly tipo: 'operando'; readonly valor: PdfObjeto }
  | { readonly tipo: 'operador'; readonly valor: string }

const esBlanco = (b: number): boolean => b === 0x20 || b === 0x0a || b === 0x0d || b === 0x09 || b === 0x0c || b === 0

function saltarImagenEnLinea(lector: Lector, vista: Buffer): void {
  // La cabecera de la imagen (diccionario) termina en la palabra ID.
  for (;;) {
    lector.saltarEspacios()
    if (lector.byte < 0) return
    if (lector.byte === 0x2f) {
      lector.leerNombre()
      continue
    }
    if (lector.byte === 0x28) {
      lector.leerCadenaLiteral()
      continue
    }
    if (lector.byte === 0x3c || lector.byte === 0x5b) {
      lector.leerObjeto(false)
      continue
    }
    const palabra = lector.leerPalabra()
    if (palabra === 'ID') break
    if (!palabra) lector.pos++
    if (palabra === 'EI') return
  }
  // Un solo blanco separa ID de los datos binarios.
  if (esBlanco(lector.byte)) lector.pos++
  // EI válido: precedido de blanco y seguido de blanco o final.
  for (let i = lector.pos + 1; i + 1 < vista.length; i++) {
    if (vista[i] !== 0x45 || vista[i + 1] !== 0x49) continue
    const antes = vista[i - 1] ?? 0
    const despues = vista[i + 2]
    if (!esBlanco(antes)) continue
    if (despues !== undefined && !esBlanco(despues) && despues !== 0x2f && despues !== 0x5b && despues !== 0x3c && despues !== 0x28) continue
    lector.pos = i + 2
    return
  }
  lector.pos = vista.length
}

export function* tokensContenido(datos: Uint8Array): Generator<TokenContenido> {
  const lector = new Lector(datos)
  const vista = Buffer.from(datos.buffer, datos.byteOffset, datos.byteLength)
  for (;;) {
    lector.saltarEspacios()
    const b = lector.byte
    if (b < 0) return
    if (b === 0x2f) {
      yield { tipo: 'operando', valor: lector.leerNombre() }
      continue
    }
    if (b === 0x28) {
      yield { tipo: 'operando', valor: { clase: 'cadena', bytes: lector.leerCadenaLiteral() } }
      continue
    }
    if (b === 0x3c || b === 0x5b) {
      yield { tipo: 'operando', valor: lector.leerObjeto(false) }
      continue
    }
    if (b === 0x5d || b === 0x3e || b === 0x29 || b === 0x7b || b === 0x7d) {
      lector.pos++
      continue
    }
    if (b === 0x2b || b === 0x2d || b === 0x2e || (b >= 0x30 && b <= 0x39)) {
      yield { tipo: 'operando', valor: { clase: 'numero', valor: lector.leerNumero() } }
      continue
    }
    const palabra = lector.leerPalabra()
    if (!palabra) {
      lector.pos++
      continue
    }
    if (palabra === 'BI') {
      saltarImagenEnLinea(lector, vista)
      yield { tipo: 'operador', valor: 'BI' }
      continue
    }
    if (palabra === 'true' || palabra === 'false' || palabra === 'null') {
      yield { tipo: 'operando', valor: { clase: 'booleano', valor: palabra === 'true' } }
      continue
    }
    yield { tipo: 'operador', valor: palabra }
  }
}
