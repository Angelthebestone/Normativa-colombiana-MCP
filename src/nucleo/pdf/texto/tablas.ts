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
export const tablaDeCodificacion = (nombre: string | undefined): Tabla => TABLAS.get(nombre) ?? ESTANDAR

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
export function unicodeDeGlifo(nombre: string): string | undefined {
  const hex = /^(?:uni([0-9a-f]{4})|u([0-9a-f]{4,6}))$/i.exec(nombre)
  return GLIFOS.get(nombre) ?? (hex ? String.fromCodePoint(Number.parseInt(hex[1] ?? hex[2]!, 16)) : undefined)
}

export type Categoria = 'espacio' | 'diacritico' | 'invisible' | undefined

const CATEGORIA = /^(\s)|(\p{Mn})|(\p{Cf})$/u

export function categoriaDe(unicode: string): Categoria {
  const m = CATEGORIA.exec(unicode)
  return m ? (m[1] ? 'espacio' : m[2] ? 'diacritico' : 'invisible') : undefined
}
