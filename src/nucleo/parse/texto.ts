const CON_TILDE = 'áàäâÁÀÄÂéèëêÉÈËÊíìïîÍÌÏÎóòöôÓÒÖÔúùüûÚÙÜÛñÑçÇ'
const SIN_TILDE = 'aaaaAAAAeeeeEEEEiiiiIIIIooooOOOOuuuuUUUUnNcC'
const TILDES: Record<string, string> = {}
for (let i = 0; i < CON_TILDE.length; i++) TILDES[CON_TILDE[i]!] = SIN_TILDE[i]!

// La clase del regex sale del mismo juego de letras: con una segunda lista, añadir una tilde a
// una sola de las dos dejaba la normalización a medias sin que nada fallara.
const CON_TILDE_EN = new RegExp(`[${CON_TILDE}]`, 'g')

export const sinTildes = (s: string): string => s.replace(CON_TILDE_EN, (c) => TILDES[c] ?? c)

export const colapsarEspacios = (s: string): string => s.replace(/\s+/g, ' ').trim()

/**
 * La forma en la que aquí se comparan dos textos: sin tildes, sin mayúsculas y sin espacios en
 * los bordes. Todo cotejo entre lo que pide el llamante y lo que publica un portal pasa por aquí.
 *
 * @example paraComparar('LEY 909') === paraComparar('ley 909') // true
 * @example paraComparar('Constitución') // 'constitucion'
 */
export const paraComparar = (s: string): string => sinTildes(s).toLowerCase().trim()

export const tieneTildes = (s: string): boolean => sinTildes(s) !== s

// Medido el 2026-10-15 contra funajax.php: el Gestor responde 500 con «?» y «&».
export const limpiarTermino = (s: string): string =>
  s.replace(/["'<>;%\\?&]/g, ' ').replace(/\s+/g, ' ').trim()

/**
 * Copia la cadena para que deje de ser un `SlicedString` que mantiene viva la cadena madre.
 *
 * Medido el 2026-12-04 con V8: el `titulo` de una norma del Gestor es un corte de ~50 caracteres
 * sobre la página HTML entera, así que mientras viva el título vive la página (~2,3 MB).
 *
 * @example aplanar('abc') // 'abc'
 */
export const aplanar = (s: string): string => (' ' + s).slice(1)
