import { PdfIlegibleError } from '../errores.ts'
import { Lector } from '../lexico.ts'

/** Un código hexadecimal, un corchete, una palabra clave o `''` si es algo que no cuenta. */
type Token = Uint8Array | string
type Tramo = { readonly primero: number; readonly ultimo: number; readonly textoDe: (codigo: number) => string }

export type MapaUnicode = { readonly unicode: (codigo: number) => string | undefined; readonly longitud: number | undefined }

const MAXIMO_TRAMO = 0x10000
const UTF16 = new TextDecoder('utf-16be')

function siguiente(lector: Lector): Token | undefined {
  for (;;) {
    lector.saltarEspacios()
    const b = lector.byte
    if (b < 0) return undefined
    if (b === 0x3c && lector.byteTras(1) !== 0x3c) return lector.leerCadenaHex()
    if (b === 0x5b || b === 0x5d) {
      lector.pos++
      return String.fromCharCode(b)
    }
    if (b === 0x2f || b === 0x28) {
      lector.leerObjeto(false)
      return ''
    }
    if (lector.enNumero()) {
      lector.leerNumero()
      return ''
    }
    const palabra = lector.leerPalabra()
    if (palabra) return palabra
    lector.pos += b === lector.byteTras(1) ? 2 : 1
    if (b === 0x3c) return ''
  }
}

function tokensDe(datos: Uint8Array): Token[] {
  const lector = new Lector(datos)
  const tokens: Token[] = []
  for (let t = siguiente(lector); t !== undefined; t = siguiente(lector)) tokens.push(t)
  return tokens
}

const codigoDe = (bytes: Uint8Array): number => bytes.reduce((v, b) => v * 256 + b, 0)

// `destino` más `delta`, sumado a su última unidad UTF-16 con acarreo.
function textoTras(destino: Uint8Array, delta: number): string {
  const copia = Uint8Array.from(destino)
  let resta = delta
  for (let i = copia.length - 2; i >= 0 && resta > 0; i -= 2) {
    const valor = copia[i]! * 256 + copia[i + 1]! + resta
    copia[i] = valor >> 8
    copia[i + 1] = valor
    resta = valor > 0xffff ? 1 : 0
  }
  return UTF16.decode(copia)
}

/** Lee el CMap de /ToUnicode: qué texto es cada código de la fuente. */
export function leerToUnicode(datos: Uint8Array): MapaUnicode {
  const tokens = tokensDe(datos)
  // Los tramos se resuelven al consultar un código: hay fuentes que declaran 65.536 y usan veinte.
  const tramos: Tramo[] = []
  let longitud: number | undefined
  let i = 0
  const par = (): readonly [Uint8Array, Uint8Array] | undefined => {
    const [a, b] = [tokens[i], tokens[i + 1]]
    if (!(a instanceof Uint8Array)) return undefined
    i++
    if (!(b instanceof Uint8Array)) return undefined
    i++
    return [a, b]
  }
  const leerTramo = (primero: number, ultimo: number): boolean => {
    if (ultimo < primero || ultimo - primero > MAXIMO_TRAMO) return false
    const destino = tokens[i++]
    if (destino instanceof Uint8Array) tramos.push({ primero, ultimo, textoDe: (codigo) => textoTras(destino, codigo - primero) })
    else if (destino === '[') {
      const fin = tokens.indexOf(']', i)
      const textos = tokens.slice(i, fin < 0 ? undefined : fin).filter((x) => typeof x !== 'string')
      tramos.push({ primero, ultimo: Math.min(ultimo, primero + textos.length - 1), textoDe: (codigo) => UTF16.decode(textos[codigo - primero]) })
      i = fin < 0 ? tokens.length : fin + 1
    } else throw new PdfIlegibleError('CMap /ToUnicode: bfrange sin destino')
    return true
  }
  while (i < tokens.length) {
    const palabra = tokens[i++]
    if (palabra === 'begincodespacerange') {
      const [bajo, alto] = par() ?? []
      if (bajo && bajo.length === alto?.length && bajo.length >= 1 && bajo.length <= 4) longitud = bajo.length
    } else if (palabra === 'beginbfchar') {
      for (let p = par(); p; p = par()) {
        const [codigo, destino] = [codigoDe(p[0]), p[1]]
        tramos.push({ primero: codigo, ultimo: codigo, textoDe: () => UTF16.decode(destino) })
      }
    } else if (palabra === 'beginbfrange') {
      for (let p = par(); p && leerTramo(codigoDe(p[0]), codigoDe(p[1])); ) p = par()
    }
  }
  return { longitud, unicode: (codigo) => tramos.findLast((t) => codigo >= t.primero && codigo <= t.ultimo)?.textoDe(codigo) }
}
