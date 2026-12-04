const CON = 'áàäâÁÀÄÂéèëêÉÈËÊíìïîÍÌÏÎóòöôÓÒÖÔúùüûÚÙÜÛñÑçÇ'
const SIN = 'aaaaAAAAeeeeEEEEiiiiIIIIooooOOOOuuuuUUUUnNcC'
const TILDES: Record<string, string> = {}
for (let i = 0; i < CON.length; i++) TILDES[CON[i]!] = SIN[i]!

export const sinTildes = (s: string): string =>
  s.replace(/[áàäâÁÀÄÂéèëêÉÈËÊíìïîÍÌÏÎóòöôÓÒÖÔúùüûÚÙÜÛñÑçÇ]/g, (c) => TILDES[c] ?? c)

export const colapsarEspacios = (s: string): string => s.replace(/\s+/g, ' ').trim()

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
