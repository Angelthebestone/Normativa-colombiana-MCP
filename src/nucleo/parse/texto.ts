const CON_TILDE = 'áàäâÁÀÄÂéèëêÉÈËÊíìïîÍÌÏÎóòöôÓÒÖÔúùüûÚÙÜÛñÑçÇ'
const SIN_TILDE = 'aaaaAAAAeeeeEEEEiiiiIIIIooooOOOOuuuuUUUUnNcC'
const TILDES: Record<string, string> = {}
for (let i = 0; i < CON_TILDE.length; i++) TILDES[CON_TILDE[i]!] = SIN_TILDE[i]!

// La clase del regex sale del mismo juego de letras: con dos listas, añadir una tilde a una sola dejaba la normalización a medias sin que nada fallara.
const CON_TILDE_EN = new RegExp(`[${CON_TILDE}]`, 'g')

export const sinTildes = (s: string): string => s.replace(CON_TILDE_EN, (c) => TILDES[c] ?? c)

export const colapsarEspacios = (s: string): string => s.replace(/\s+/g, ' ').trim()

/**
 * Forma canónica de comparación: sin tildes, sin mayúsculas y sin espacios en los bordes.
 *
 * @example paraComparar('LEY 909') === paraComparar('ley 909') // true
 */
export const paraComparar = (s: string): string => sinTildes(s).toLowerCase().trim()

export const tieneTildes = (s: string): boolean => sinTildes(s) !== s

// Medido el 2026-10-15 contra funajax.php: el Gestor responde 500 con «?» y «&».
export const limpiarTermino = (s: string): string =>
  s.replace(/["'<>;%\\?&]/g, ' ').replace(/\s+/g, ' ').trim()

/**
 * Copia la cadena para que deje de ser un `SlicedString` que retiene la página entera (~2,3 MB, medido el 2026-12-04).
 *
 * @example aplanar('abc') // 'abc'
 */
export const aplanar = (s: string): string => (' ' + s).slice(1)
