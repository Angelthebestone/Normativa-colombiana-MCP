import type { DocumentoPdf } from '../documento.ts'
import { PdfIlegibleError, type Diccionario, Flujo, numeroDe, type Objeto } from '../tipos.ts'
import { Lector } from '../lexico.ts'

const COMPATIBILIDAD = /([ µ;ຳ -  Ωﬀ-ﬄﬆﬠ-זּטּ-לּמּנּסּףּפּצּ-ﮡﮤ-ﮩﮮ-ﮱﯓ-ﯜﯞ-ﯧﯪ-ﯸﯼﯽﰀ-ﱝﱤ-ﳱﳵ-ﴽﶈﷴﷺﷻﹱﹷﹹﹻﹽ]+)|(ﬅ+)/gu
// Los caracteres de control, salvo tabulador y saltos de línea.
// oxlint-disable-next-line no-control-regex -- quitarlos es justo lo que hace
const CONTROL = /[\0-\x08\x0b\x0c\x0e-\x1f\x7f]/g

/** Descompone las ligaduras y formas de compatibilidad («ﬁ» en «fi») y quita los caracteres de control. */
export const normalizarUnicode = (texto: string): string =>
  texto.replace(CONTROL, '').replace(COMPATIBILIDAD, (_, rango: string | undefined) => (rango ? rango.normalize('NFKC') : 'ſt'))

export type Matriz = readonly [number, number, number, number, number, number]

export const IDENTIDAD: Matriz = [1, 0, 0, 1, 0, 0]

/** El número en esa posición, o cero. */
export const numeroA = (ops: ReadonlyArray<Objeto>, i: number): number => numeroDe(ops[i]) ?? 0

export const matrizDe = (ops: ReadonlyArray<Objeto>): Matriz => [numeroA(ops, 0), numeroA(ops, 1), numeroA(ops, 2), numeroA(ops, 3), numeroA(ops, 4), numeroA(ops, 5)]

/** La matriz que declara un diccionario, o `defecto` si no está completa. */
export const matrizO = (valores: ReadonlyArray<Objeto>, defecto: Matriz): Matriz => (valores.length < 6 ? defecto : matrizDe(valores))

export function componer(a: Matriz, b: Matriz): Matriz {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ]
}

export function avanzar(m: Matriz, tx: number, ty: number): Matriz {
  return [m[0], m[1], m[2], m[3], m[0] * tx + m[2] * ty + m[4], m[1] * tx + m[3] * ty + m[5]]
}

const WIN_ANSI_ALTO: Readonly<Record<number, string>> = {
  0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ',
  0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“',
  0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›',
  0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ',
}

const MAC_ALTO = [
  'ÄÅÇÉÑÖÜá', 'àâäãåçéè', 'êëíìîïñó', 'òôöõúùûü',
  '†°¢£§•¶ß', '®©™´¨≠ÆØ', '∞±≤≥¥µ∂∑', '∏π∫ªºΩæø',
  '¿¡¬√ƒ≈∆«', '»… ÀÃÕŒœ', '–—“”‘’÷◊', 'ÿŸ⁄€‹›ﬁﬂ',
  '‡·‚„‰ÂÊÁ', 'ËÈÍÎÏÌÓÔ', 'ÒÚÛÙıˆ˜', '¯˘˙˚¸˝˛ˇ',
].join('')

const STANDARD_ALTO: Readonly<Record<number, string>> = {
  0xa1: '¡', 0xa2: '¢', 0xa3: '£', 0xa4: '⁄', 0xa5: '¥', 0xa6: 'ƒ', 0xa7: '§', 0xa8: '¤',
  0xa9: "'", 0xaa: '“', 0xab: '«', 0xac: '‹', 0xad: '›', 0xae: 'ﬁ', 0xaf: 'ﬂ', 0xb1: '–',
  0xb2: '†', 0xb3: '‡', 0xb4: '·', 0xb6: '¶', 0xb7: '•', 0xb8: '‚', 0xb9: '„', 0xba: '”',
  0xbb: '»', 0xbc: '…', 0xbd: '‰', 0xbf: '¿', 0xc1: '`', 0xc2: '´', 0xc3: 'ˆ', 0xc4: '˜',
  0xc5: '¯', 0xc6: '˘', 0xc7: '˙', 0xc8: '¨', 0xca: '˚', 0xcb: '¸', 0xcd: '˝', 0xce: '˛',
  0xcf: 'ˇ', 0xd0: '—', 0xe1: 'Æ', 0xe3: 'ª', 0xe8: 'Ł', 0xe9: 'Ø', 0xea: 'Œ', 0xeb: 'º',
  0xf1: 'æ', 0xf5: 'ı', 0xf8: 'ł', 0xf9: 'ø', 0xfa: 'œ', 0xfb: 'ß',
}

type Tabla = ReadonlyMap<number, string>

const tramo = (desde: number, hasta: number): Array<[number, string]> => Array.from({ length: hasta - desde + 1 }, (_, i) => [desde + i, String.fromCharCode(desde + i)])
const pares = (tabla: Readonly<Record<number, string>>): Array<[number, string]> => Object.entries(tabla).map(([c, s]) => [Number(c), s])

const ASCII = tramo(0x20, 0x7e)
const ESTANDAR: Tabla = new Map([...ASCII, [0x27, '’'], [0x60, '‘'], ...pares(STANDARD_ALTO)])
const TABLAS: ReadonlyMap<string | undefined, Tabla> = new Map([
  ['WinAnsiEncoding', new Map([...ASCII, ...pares(WIN_ANSI_ALTO), ...tramo(0xa0, 0xff)])],
  ['MacRomanEncoding', new Map([...ASCII, ...Array.from(MAC_ALTO, (s, i): [number, string] => [0x80 + i, s])])],
])

/** Qué letra es cada código en una codificación base; la estándar si no es otra conocida. */
const tablaDeCodificacion = (nombre: string | undefined): Tabla => TABLAS.get(nombre) ?? ESTANDAR

const ACENTOS: Readonly<Record<string, string>> = {
  acute: '\u0301', grave: '\u0300', circumflex: '\u0302', tilde: '\u0303', dieresis: '\u0308',
  ring: '\u030a', cedilla: '\u0327', caron: '\u030c', breve: '\u0306', macron: '\u0304',
  ogonek: '\u0328', dotaccent: '\u0307', hungarumlaut: '\u030b',
}

const SIGNOS: Readonly<Record<string, string>> = {
  space: ' ', exclam: '!', quotedbl: '"', numbersign: '#', dollar: '$', percent: '%', ampersand: '&',
  quotesingle: "'", parenleft: '(', parenright: ')', asterisk: '*', plus: '+', comma: ',', hyphen: '-',
  period: '.', slash: '/', zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6',
  seven: '7', eight: '8', nine: '9', colon: ':', semicolon: ';', less: '<', equal: '=', greater: '>',
  question: '?', at: '@', bracketleft: '[', backslash: '\\', bracketright: ']', asciicircum: '^',
  underscore: '_', grave: '`', braceleft: '{', bar: '|', braceright: '}', asciitilde: '~',
  quoteright: '’', quoteleft: '‘', quotedblleft: '“', quotedblright: '”', quotesinglbase: '‚',
  quotedblbase: '„', guillemotleft: '«', guillemotright: '»', guilsinglleft: '‹', guilsinglright: '›',
  endash: '–', emdash: '—', bullet: '•', ellipsis: '…', perthousand: '‰', section: '§', paragraph: '¶',
  periodcentered: '·', degree: '°', ordfeminine: 'ª', ordmasculine: 'º', questiondown: '¿',
  exclamdown: '¡', copyright: '©', registered: '®', trademark: '™', euro: '€', sterling: '£',
  yen: '¥', cent: '¢', currency: '¤', florin: 'ƒ', fraction: '⁄', dagger: '†', daggerdbl: '‡',
  germandbls: 'ß', AE: 'Æ', ae: 'æ', OE: 'Œ', oe: 'œ', Oslash: 'Ø', oslash: 'ø', Lslash: 'Ł',
  lslash: 'ł', dotlessi: 'ı', dotlessj: 'ȷ', eth: 'ð', ETH: 'Ð', thorn: 'þ', THORN: 'Þ',
  mu: 'μ', multiply: '×', divide: '÷', plusminus: '±', minus: '−', nbspace: '\u00a0', sfthyphen: '\u00ad',
  onehalf: '½', onequarter: '¼', threequarters: '¾', onesuperior: '¹', twosuperior: '²',
  threesuperior: '³', brokenbar: '¦', logicalnot: '¬',
  fi: 'ﬁ', fl: 'ﬂ', ff: 'ﬀ', ffi: 'ﬃ', ffl: 'ﬄ', circumflex: 'ˆ', tilde: '˜', dieresis: '¨',
  acute: '´', cedilla: '¸', macron: '¯', breve: '˘', dotaccent: '˙', ring: '˚', ogonek: '˛',
  caron: 'ˇ', hungarumlaut: '˝', commaaccent: '¸', notequal: '≠', infinity: '∞',
  lessequal: '≤', greaterequal: '≥', summation: '∑', product: '∏', integral: '∫', radical: '√',
  approxequal: '≈', Delta: '∆', Omega: 'Ω', pi: 'π', lozenge: '◊', arrowleft: '←', arrowright: '→',
  arrowup: '↑', arrowdown: '↓', arrowboth: '↔', openbullet: '◦', checkmark: '✓',
}

const GLIFOS = new Map<string, string>(Object.entries(SIGNOS))

for (const letra of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz') {
  GLIFOS.set(letra, letra)
  for (const [acento, combinante] of Object.entries(ACENTOS)) GLIFOS.set(letra + acento, (letra + combinante).normalize('NFC'))
}

/** La letra de un glifo por su nombre: de la lista de Adobe, «uni00F1» o «u1F600». */
function unicodeDeGlifo(nombre: string): string | undefined {
  const hex = /^(?:uni([0-9a-f]{4})|u([0-9a-f]{4,6}))$/i.exec(nombre)
  return GLIFOS.get(nombre) ?? (hex ? String.fromCodePoint(Number.parseInt(hex[1] ?? hex[2]!, 16)) : undefined)
}

type Categoria = 'espacio' | 'diacritico' | 'invisible' | undefined

const CATEGORIA = /^(\s)|(\p{Mn})|(\p{Cf})$/u

function categoriaDe(unicode: string): Categoria {
  const m = CATEGORIA.exec(unicode)
  return m ? (m[1] ? 'espacio' : m[2] ? 'diacritico' : 'invisible') : undefined
}

/** Un código hexadecimal, un corchete, una palabra clave o `''` si es algo que no cuenta. */
type Token = Uint8Array | string
type Tramo = { readonly primero: number; readonly ultimo: number; readonly textoDe: (codigo: number) => string }

type MapaUnicode = { readonly unicode: (codigo: number) => string | undefined; readonly longitud: number | undefined }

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
function leerToUnicode(datos: Uint8Array): MapaUnicode {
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

const ANCHO_MEDIO = 500
const ANCHO_COMPUESTO = 1000
const MATRIZ_DE_FUENTE: Matriz = [0.001, 0, 0, 0.001, 0, 0]

type Glifo = { readonly codigo: number; readonly unicode: string | undefined; readonly ancho: number; readonly categoria: Categoria }
export type FuentePdf = { readonly vertical: boolean; readonly escala: number; readonly glifos: (bytes: Uint8Array) => ReadonlyArray<Glifo> }
type Codificacion = { readonly unicode: (codigo: number) => string | undefined; readonly longitud: number; readonly ancho: (codigo: number) => number }

function diferenciasDe(items: ReadonlyArray<Objeto>): ReadonlyMap<number, string> {
  const mapa = new Map<number, string>()
  let codigo = 0
  for (const item of items) {
    if (typeof item === 'number') codigo = item
    else if (typeof item === 'string') mapa.set(codigo++, item)
  }
  return mapa
}

const anchosDesde = (primero: number, items: ReadonlyArray<Objeto>): Array<[number, number]> => items.flatMap((x, i) => (typeof x === 'number' ? [[primero + i, x]] : []))

function anchosSimples(doc: DocumentoPdf, dict: Diccionario): Codificacion['ancho'] {
  const anchos = new Map(anchosDesde(doc.numero(dict, 'FirstChar') ?? 0, doc.arreglo(dict, 'Widths')))
  const defecto = doc.numero(doc.dict(dict.get('FontDescriptor')), 'MissingWidth') ?? (anchos.size ? 0 : ANCHO_MEDIO)
  return (codigo) => anchos.get(codigo) ?? defecto
}

// /W mezcla «primero [anchos…]» y «primero último ancho».
function anchosCompuestos(doc: DocumentoPdf, dict: Diccionario | undefined): Codificacion['ancho'] {
  const anchos = new Map<number, number>()
  const w = doc.arreglo(dict, 'W')
  for (let i = 0; i < w.length; ) {
    const [primero, siguiente, ancho] = w.slice(i, i + 3)
    if (typeof primero !== 'number') break
    if (Array.isArray(siguiente)) {
      for (const [codigo, x] of anchosDesde(primero, siguiente)) anchos.set(codigo, x)
      i += 2
    } else {
      const ultimo = numeroDe(siguiente)
      if (ultimo === undefined || typeof ancho !== 'number') break
      for (let c = primero; c <= ultimo && c - primero < MAXIMO_TRAMO; c++) anchos.set(c, ancho)
      i += 3
    }
  }
  const defecto = doc.numero(dict, 'DW') ?? ANCHO_COMPUESTO
  return (codigo) => anchos.get(codigo) ?? defecto
}

function codificacionDe(doc: DocumentoPdf, dict: Diccionario): Codificacion {
  const flujo = doc.resolver(dict.get('ToUnicode'))
  const mapa = flujo instanceof Flujo ? leerToUnicode(doc.datosDe(flujo)) : undefined
  const nombre = doc.nombre(dict, 'Encoding')
  if (doc.nombre(dict, 'Subtype') === 'Type0') {
    if (!mapa && nombre !== 'Identity-H' && nombre !== 'Identity-V') {
      throw new PdfIlegibleError(`la fuente Type0 usa la codificación «${nombre ?? '(sin nombre)'}» y no trae /ToUnicode: no se puede saber qué letra es cada código`)
    }
    return { longitud: mapa?.longitud ?? 2, unicode: (c) => mapa?.unicode(c), ancho: anchosCompuestos(doc, doc.dict(doc.arreglo(dict, 'DescendantFonts')[0])) }
  }
  const propia = doc.dict(dict.get('Encoding'))
  const diferencias = diferenciasDe(doc.arreglo(propia, 'Differences'))
  // Una TrueType sin /Encoding escribe en Windows-1252: con la tabla estándar «á» salía «Æ» y «ó» se perdía (SAMAI, medido el 2026-12-26).
  const porDefecto = !propia && doc.nombre(dict, 'Subtype') === 'TrueType' ? 'WinAnsiEncoding' : undefined
  const base = tablaDeCodificacion(nombre ?? doc.nombre(propia, 'BaseEncoding') ?? porDefecto)
  const unicode = (codigo: number): string | undefined => {
    const glifo = diferencias.get(codigo)
    return mapa?.unicode(codigo) ?? (glifo === undefined ? base.get(codigo) : unicodeDeGlifo(glifo))
  }
  return { longitud: 1, unicode, ancho: anchosSimples(doc, dict) }
}

/** Una fuente del PDF; `deducir` propone la letra de un código que ella no declara. */
export function cargarFuente(doc: DocumentoPdf, dict: Diccionario, deducir?: (codigo: number) => string | undefined): FuentePdf {
  const { unicode, longitud, ancho } = codificacionDe(doc, dict)
  const conocidos = new Map<number, Glifo>()
  const glifoDe = (codigo: number): Glifo => {
    const texto = unicode(codigo) ?? deducir?.(codigo)
    const glifo = { codigo, unicode: texto, ancho: ancho(codigo), categoria: categoriaDe(texto ?? '') }
    conocidos.set(codigo, glifo)
    return glifo
  }
  return {
    vertical: doc.nombre(dict, 'Subtype') === 'Type0' && doc.nombre(dict, 'Encoding') === 'Identity-V',
    escala: matrizO(doc.arreglo(dict, 'FontMatrix'), MATRIZ_DE_FUENTE)[0],
    glifos: (bytes) => {
      const glifos: Glifo[] = []
      for (let i = 0; i + longitud <= bytes.length; i += longitud) {
        let codigo = 0
        for (let k = i; k < i + longitud; k++) codigo = codigo * 256 + bytes[k]!
        glifos.push(conocidos.get(codigo) ?? glifoDe(codigo))
      }
      return glifos
    },
  }
}
