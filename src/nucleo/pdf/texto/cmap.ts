/**
 * CMap /ToUnicode (ISO 32000-1, §9.10.3): el mapa que dice qué letra es cada
 * código de la fuente. Sin él, un Type0 con Identity-H son números y la página
 * se marca ilegible en vez de inventar texto.
 */
import { PdfIlegibleError } from '../errores.ts'
import { Lector } from '../lexico.ts'

type MapaUnicode = {
  readonly mapa: ReadonlyMap<number, string>
  /** Bytes por código de origen si el CMap lo declara (Identity-H: 2). */
  readonly longitudOrigen: number | undefined
  /** `<0000> <FFFF> <0000>`: el código ya es el Unicode y no se guardan 65.536 entradas. */
  readonly identidad: boolean
}

type Token =
  | { readonly tipo: 'hex'; readonly bytes: Uint8Array }
  | { readonly tipo: 'palabra'; readonly valor: string }
  | { readonly tipo: 'numero'; readonly valor: number }
  | { readonly tipo: 'corchete'; readonly abre: boolean }

const esLetra = (b: number): boolean => b >= 0x41 && b <= 0x5a || b >= 0x61 && b <= 0x7a || b === 0x2d || b === 0x5f

function tokens(datos: Uint8Array): Token[] {
  const lector = new Lector(datos)
  const salida: Token[] = []
  for (;;) {
    lector.saltarEspacios()
    if (lector.byte < 0) return salida
    const b = lector.byte
    if (b === 0x3c) {
      if (lector.byteEn(lector.pos + 1) === 0x3c) {
        lector.pos += 2
        salida.push({ tipo: 'palabra', valor: 'diccionario' })
        continue
      }
      salida.push({ tipo: 'hex', bytes: lector.leerCadenaHex() })
      continue
    }
    if (b === 0x3e) {
      lector.pos += lector.byteEn(lector.pos + 1) === 0x3e ? 2 : 1
      continue
    }
    if (b === 0x5b || b === 0x5d) {
      lector.pos++
      salida.push({ tipo: 'corchete', abre: b === 0x5b })
      continue
    }
    if (b === 0x2f) {
      lector.leerNombre()
      salida.push({ tipo: 'palabra', valor: 'nombre' })
      continue
    }
    if (b === 0x28) {
      lector.leerCadenaLiteral()
      salida.push({ tipo: 'palabra', valor: 'cadena' })
      continue
    }
    if (b === 0x2b || b === 0x2d || (b >= 0x30 && b <= 0x39) || b === 0x2e) {
      salida.push({ tipo: 'numero', valor: lector.leerNumero() })
      continue
    }
    if (esLetra(b)) {
      salida.push({ tipo: 'palabra', valor: lector.leerPalabra() })
      continue
    }
    lector.pos++
  }
}

const utf16 = (bytes: Uint8Array): string => new TextDecoder('utf-16be').decode(bytes)

const numeroDe = (bytes: Uint8Array): number => {
  let v = 0
  for (const b of bytes) v = v * 256 + b
  return v
}

/** Suma `delta` a la última unidad UTF-16 del destino de un bfrange. */
function sumarUnidad(destino: Uint8Array, delta: number): string {
  const copia = Uint8Array.from(destino)
  let resta = delta
  for (let i = copia.length - 2; i >= 0 && resta > 0; i -= 2) {
    const valor = ((copia[i] ?? 0) << 8) | (copia[i + 1] ?? 0)
    const nuevo = valor + resta
    copia[i] = (nuevo >> 8) & 0xff
    copia[i + 1] = nuevo & 0xff
    resta = nuevo > 0xffff ? 1 : 0
  }
  return utf16(copia)
}

type Cursor = { readonly t: ReadonlyArray<Token>; i: number }

const esCierre = (c: Cursor): boolean => {
  const token = c.t[c.i]
  return token?.tipo === 'corchete' && !token.abre
}

function siguienteHex(c: Cursor): Uint8Array | undefined {
  const token = c.t[c.i]
  if (token?.tipo !== 'hex') return undefined
  c.i++
  return token.bytes
}

/** `beginbfchar`: pares origen → destino hasta que dejen de serlo. */
function leerBfchar(c: Cursor, mapa: Map<number, string>): void {
  c.i++
  for (;;) {
    const origen = siguienteHex(c)
    const destino = siguienteHex(c)
    if (!origen || !destino) return
    mapa.set(numeroDe(origen), utf16(destino))
  }
}

/** `beginbfrange`: tres formas (destino continuo, lista entre corchetes, o identidad total). */
function leerBfrange(c: Cursor, mapa: Map<number, string>): boolean {
  let identidad = false
  c.i++
  for (;;) {
    const bajo = siguienteHex(c)
    const alto = siguienteHex(c)
    if (!bajo || !alto) return identidad
    const primero = numeroDe(bajo)
    const ultimo = numeroDe(alto)
    if (ultimo < primero || ultimo - primero > 0x10000) return identidad
    const actual = c.t[c.i]
    if (actual?.tipo === 'hex') {
      const destino = siguienteHex(c)
      if (!destino) return identidad
      // Solo el rango completo 0x0000–0xFFFF se mapea a sí mismo sin guardar
      // 65.536 entradas. Un rango identidad parcial se expande: tratar todo el
      // CMap como identidad fabricaba glifos para códigos que no mapea y
      // pisaba los `bfchar` (un glifo que el PDF sí declara).
      if (
        primero === 0 &&
        ultimo === 0xffff &&
        utf16(destino) === utf16(bajo) &&
        sumarUnidad(destino, ultimo - primero) === utf16(alto)
      ) {
        identidad = true
        continue
      }
      for (let codigo = primero; codigo <= ultimo; codigo++) mapa.set(codigo, sumarUnidad(destino, codigo - primero))
      continue
    }
    if (actual?.tipo === 'corchete' && actual.abre) {
      c.i++
      let codigo = primero
      while (c.t[c.i] !== undefined && !esCierre(c)) {
        const destino = siguienteHex(c)
        if (!destino) {
          c.i++
          continue
        }
        if (codigo <= ultimo) mapa.set(codigo, utf16(destino))
        codigo++
      }
      c.i++
      continue
    }
    throw new PdfIlegibleError('CMap /ToUnicode: bfrange sin destino')
  }
}

export function leerToUnicode(datos: Uint8Array): MapaUnicode {
  const c: Cursor = { t: tokens(datos), i: 0 }
  const mapa = new Map<number, string>()
  let longitudOrigen: number | undefined
  let identidad = false
  while (c.i < c.t.length) {
    const token = c.t[c.i]
    if (token?.tipo !== 'palabra') {
      c.i++
      continue
    }
    if (token.valor === 'begincodespacerange') {
      // La palabra clave va primero: sin avanzar, `siguienteHex` devuelve el
      // propio token y la longitud del código queda siempre sin declarar.
      c.i++
      const bajo = siguienteHex(c)
      const alto = siguienteHex(c)
      if (bajo && alto && bajo.length === alto.length && bajo.length >= 1 && bajo.length <= 4) {
        longitudOrigen = bajo.length
      }
      continue
    }
    if (token.valor === 'beginbfchar') {
      leerBfchar(c, mapa)
      continue
    }
    if (token.valor === 'beginbfrange') {
      if (leerBfrange(c, mapa)) identidad = true
      continue
    }
    c.i++
  }
  return { mapa, longitudOrigen, identidad }
}

/**
 * Texto de un código según su /ToUnicode. El mapa explícito gana siempre al
 * atajo de identidad: un `bfchar` redefinido no puede desaparecer detrás de un
 * `bfrange` identidad, y un código que el CMap no mapea devuelve `null` para
 * que la página se marque ilegible en vez de inventar el carácter.
 *
 * ```ts
 * unicodeDe({ mapa: new Map([[0x41, 'X']]), longitudOrigen: 1, identidad: true }, 0x41) // 'X'
 * unicodeDe({ mapa: new Map(), longitudOrigen: 2, identidad: false }, 0x41) // null
 * ```
 */
export function unicodeDe(mapaUnicode: MapaUnicode, codigo: number): string | null {
  const propio = mapaUnicode.mapa.get(codigo)
  if (propio !== undefined) return propio
  return mapaUnicode.identidad && codigo >= 0 && codigo <= 0xffff ? String.fromCharCode(codigo) : null
}
