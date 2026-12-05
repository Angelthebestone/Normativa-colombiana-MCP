/**
 * Codificaciones simples de PDF y nombres de glifo (Adobe Glyph List, el tramo
 * que usan los documentos en español) a Unicode. Las tablas se derivan de sus
 * reglas al cargar: no hay 256 literales que revisar a ojo.
 */

// --- CP1252 (WinAnsiEncoding), ISO 32000-1 anexo D -------------------------

const WIN_ANSI_ALTO: Record<number, string> = {
  0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡', 0x88: 'ˆ',
  0x89: '‰', 0x8a: 'Š', 0x8b: '‹', 0x8c: 'Œ', 0x8e: 'Ž', 0x91: '‘', 0x92: '’', 0x93: '“',
  0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜', 0x99: '™', 0x9a: 'š', 0x9b: '›',
  0x9c: 'œ', 0x9e: 'ž', 0x9f: 'Ÿ',
}

function winAnsi(): Map<number, string> {
  const t = new Map<number, string>()
  for (let c = 0x20; c <= 0x7e; c++) t.set(c, String.fromCharCode(c))
  for (const [c, s] of Object.entries(WIN_ANSI_ALTO)) t.set(Number(c), s)
  for (let c = 0xa0; c <= 0xff; c++) t.set(c, String.fromCharCode(c))
  // Los huecos de CP1252 no tienen glifo; el espacio duro es el 0xA0.
  return t
}

// --- MacRomanEncoding, ISO 32000-1 anexo D --------------------------------

const MAC_ALTO = [
  'ÄÅÇÉÑÖÜá', 'àâäãåçéè', 'êëíìîïñó', 'òôöõúùûü',
  '†°¢£§•¶ß', '®©™´¨≠ÆØ', '∞±≤≥¥µ∂∑', '∏π∫ªºΩæø',
  '¿¡¬√ƒ≈∆«', '»… ÀÃÕŒœ', '–—“”‘’÷◊', 'ÿŸ⁄€‹›ﬁﬂ',
  '‡·‚„‰ÂÊÁ', 'ËÈÍÎÏÌÓÔ', 'ÒÚÛÙıˆ˜', '¯˘˙˚¸˝˛ˇ',
].join('')

function macRoman(): Map<number, string> {
  const t = new Map<number, string>()
  for (let c = 0x20; c <= 0x7e; c++) t.set(c, String.fromCharCode(c))
  for (let i = 0; i < 128; i++) t.set(0x80 + i, MAC_ALTO[i] ?? '')
  return t
}

// --- StandardEncoding, ISO 32000-1 anexo D --------------------------------

const STANDARD_ALTO: Record<number, string> = {
  0xa1: '¡', 0xa2: '¢', 0xa3: '£', 0xa4: '⁄', 0xa5: '¥', 0xa6: 'ƒ', 0xa7: '§', 0xa8: '¤',
  0xa9: "'", 0xaa: '“', 0xab: '«', 0xac: '‹', 0xad: '›', 0xae: 'ﬁ', 0xaf: 'ﬂ', 0xb1: '–',
  0xb2: '†', 0xb3: '‡', 0xb4: '·', 0xb6: '¶', 0xb7: '•', 0xb8: '‚', 0xb9: '„', 0xba: '”',
  0xbb: '»', 0xbc: '…', 0xbd: '‰', 0xbf: '¿', 0xc1: '`', 0xc2: '´', 0xc3: 'ˆ', 0xc4: '˜',
  0xc5: '¯', 0xc6: '˘', 0xc7: '˙', 0xc8: '¨', 0xca: '˚', 0xcb: '¸', 0xcd: '˝', 0xce: '˛',
  0xcf: 'ˇ', 0xd0: '—', 0xe1: 'Æ', 0xe3: 'ª', 0xe8: 'Ł', 0xe9: 'Ø', 0xea: 'Œ', 0xeb: 'º',
  0xf1: 'æ', 0xf5: 'ı', 0xf8: 'ł', 0xf9: 'ø', 0xfa: 'œ', 0xfb: 'ß',
}

function standard(): Map<number, string> {
  const t = new Map<number, string>()
  for (let c = 0x20; c <= 0x7e; c++) t.set(c, String.fromCharCode(c))
  t.set(0x27, '’')
  t.set(0x60, '‘')
  for (const [c, s] of Object.entries(STANDARD_ALTO)) t.set(Number(c), s)
  return t
}

const TABLAS = new Map<string, Map<number, string>>()

/** Las tres de base de PDF. Se construyen una vez: hay páginas con 80 fuentes. */
export function tablaDeCodificacion(nombre: string): Map<number, string> {
  const guardada = TABLAS.get(nombre)
  if (guardada) return guardada
  const tabla = nombre === 'WinAnsiEncoding' ? winAnsi() : nombre === 'MacRomanEncoding' ? macRoman() : standard()
  TABLAS.set(nombre, tabla)
  return tabla
}

// --- Nombres de glifo ------------------------------------------------------

const ACENTOS: Record<string, string> = {
  acute: '\u0301', grave: '\u0300', circumflex: '\u0302', tilde: '\u0303', dieresis: '\u0308',
  ring: '\u030a', cedilla: '\u0327', caron: '\u030c', breve: '\u0306', macron: '\u0304',
  ogonek: '\u0328', dotaccent: '\u0307', hungarumlaut: '\u030b',
}

const SIGNOS: Record<string, string> = {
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

for (const [base = '', letra = ''] of [
  ['A', 'A'], ['B', 'B'], ['C', 'C'], ['D', 'D'], ['E', 'E'], ['F', 'F'], ['G', 'G'], ['H', 'H'],
  ['I', 'I'], ['J', 'J'], ['K', 'K'], ['L', 'L'], ['M', 'M'], ['N', 'N'], ['O', 'O'], ['P', 'P'],
  ['Q', 'Q'], ['R', 'R'], ['S', 'S'], ['T', 'T'], ['U', 'U'], ['V', 'V'], ['W', 'W'], ['X', 'X'],
  ['Y', 'Y'], ['Z', 'Z'], ['a', 'a'], ['b', 'b'], ['c', 'c'], ['d', 'd'], ['e', 'e'], ['f', 'f'],
  ['g', 'g'], ['h', 'h'], ['i', 'i'], ['j', 'j'], ['k', 'k'], ['l', 'l'], ['m', 'm'], ['n', 'n'],
  ['o', 'o'], ['p', 'p'], ['q', 'q'], ['r', 'r'], ['s', 's'], ['t', 't'], ['u', 'u'], ['v', 'v'],
  ['w', 'w'], ['x', 'x'], ['y', 'y'], ['z', 'z'],
]) {
  GLIFOS.set(base, letra)
  for (const [acento, combinante] of Object.entries(ACENTOS)) {
    GLIFOS.set(base + acento, `${letra}${combinante}`.normalize('NFC'))
  }
}

/** Unicode de un nombre de glifo, o undefined si el nombre no dice nada. */
export function unicodeDeGlifo(nombre: string): string | undefined {
  const directo = GLIFOS.get(nombre)
  if (directo !== undefined) return directo
  // «uni00E1», «u1F600»: convención de la AGL para lo que no tiene nombre.
  const uni = /^uni([0-9A-Fa-f]{4})$/.exec(nombre)
  if (uni) return String.fromCharCode(Number.parseInt(uni[1]!, 16))
  const u = /^u([0-9A-Fa-f]{4,6})$/.exec(nombre)
  if (u) return String.fromCodePoint(Number.parseInt(u[1]!, 16))
  return undefined
}

export function esBlanco(unicode: string): boolean {
  return unicode === ' ' || unicode === '\u00a0' || unicode === '\t' || unicode === '\n' || unicode === '\r'
}

/**
 * Cómo trata pdf.js cada carácter al armar el texto (su `getCharUnicodeCategory`,
 * medido el 2026-12-04): `\s` es espacio, las marcas de formato (`\p{Cf}`, p. ej.
 * el guion blando) se descartan y los diacríticos combinantes (`\p{Mn}`) no
 * abren ni cierran línea aunque su glifo tenga métrica.
 */
export type CategoriaChar = {
  readonly espacio: boolean
  readonly marcaInvisible: boolean
  readonly diacritico: boolean
}

const CATEGORIA = /^(\s)|(\p{Mn})|(\p{Cf})$/u

export function categoriaDe(unicode: string): CategoriaChar {
  const m = CATEGORIA.exec(unicode)
  return { espacio: Boolean(m?.[1]), diacritico: Boolean(m?.[2]), marcaInvisible: Boolean(m?.[3]) }
}
