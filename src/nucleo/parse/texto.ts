const CON = 'áàäâÁÀÄÂéèëêÉÈËÊíìïîÍÌÏÎóòöôÓÒÖÔúùüûÚÙÜÛñÑçÇ'
const SIN = 'aaaaAAAAeeeeEEEEiiiiIIIIooooOOOOuuuuUUUUnNcC'
const TILDES: Record<string, string> = {}
for (let i = 0; i < CON.length; i++) TILDES[CON[i]!] = SIN[i]!

/** Quita tildes conservando la longitud, para poder cortar el texto original por índice. */
export const sinTildes = (s: string): string =>
  s.replace(/[áàäâÁÀÄÂéèëêÉÈËÊíìïîÍÌÏÎóòöôÓÒÖÔúùüûÚÙÜÛñÑçÇ]/g, (c) => TILDES[c] ?? c)

export const colapsarEspacios = (s: string): string => s.replace(/\s+/g, ' ').trim()

export const tieneTildes = (s: string): boolean => sinTildes(s) !== s

// Los portales devuelven error ante comillas y signos de control. El buscador del
// Gestor responde 500 con «?» y «&», también dentro de una palabra (medido el
// 2026-10-15 contra `funajax.php`); «¿», «#» y «%» responden 200.
export const limpiarTermino = (s: string): string =>
  s.replace(/["'<>;%\\?&]/g, ' ').replace(/\s+/g, ' ').trim()
