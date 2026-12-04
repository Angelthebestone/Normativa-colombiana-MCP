/**
 * CMap /ToUnicode (ISO 32000-1, §9.10.3): el mapa que dice qué letra es cada
 * código de la fuente. Sin él, un Type0 con Identity-H son números y la página
 * se marca ilegible en vez de inventar texto.
 */
import { PdfIlegibleError } from '../errores.ts'
import { Lector } from '../lexico.ts'

export type MapaUnicode = {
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

export function leerToUnicode(datos: Uint8Array): MapaUnicode {
  const t = tokens(datos)
  const mapa = new Map<number, string>()
  let longitudOrigen: number | undefined
  let identidad = false
  let i = 0
  const hex = (): Uint8Array | undefined => {
    const token = t[i]
    if (token?.tipo !== 'hex') return undefined
    i++
    return token.bytes
  }
  while (i < t.length) {
    const token = t[i]
    if (token?.tipo !== 'palabra') {
      i++
      continue
    }
    if (token.valor === 'begincodespacerange') {
      const bajo = hex()
      const alto = hex()
      if (bajo && alto && bajo.length === alto.length) longitudOrigen = bajo.length
      i++
      continue
    }
    if (token.valor === 'beginbfchar') {
      i++
      for (;;) {
        const origen = hex()
        const destino = hex()
        if (!origen || !destino) break
        mapa.set(numeroDe(origen), utf16(destino))
      }
      continue
    }
    if (token.valor === 'beginbfrange') {
      i++
      for (;;) {
        const bajo = hex()
        const alto = hex()
        if (!bajo || !alto) break
        const primero = numeroDe(bajo)
        const ultimo = numeroDe(alto)
        if (ultimo < primero || ultimo - primero > 0x10000) break
        if (t[i]?.tipo === 'hex') {
          const destino = hex()
          if (!destino) break
          // Un rango que se mapea a sí mismo es la identidad: dos comprobaciones en vez de 65.536 entradas.
          if (utf16(destino) === utf16(bajo) && sumarUnidad(destino, ultimo - primero) === utf16(alto)) {
            identidad = true
            continue
          }
          for (let c = primero; c <= ultimo; c++) mapa.set(c, sumarUnidad(destino, c - primero))
          continue
        }
        if (t[i]?.tipo === 'corchete' && (t[i] as { abre: boolean }).abre) {
          i++
          let c = primero
          while (i < t.length && !(t[i]?.tipo === 'corchete' && !(t[i] as { abre: boolean }).abre)) {
            const destino = hex()
            if (!destino) {
              i++
              continue
            }
            if (c <= ultimo) mapa.set(c, utf16(destino))
            c++
          }
          i++
          continue
        }
        throw new PdfIlegibleError('CMap /ToUnicode: bfrange sin destino')
      }
      continue
    }
    i++
  }
  return { mapa, longitudOrigen, identidad }
}
