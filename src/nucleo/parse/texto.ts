const CON = 'áàäâÁÀÄÂéèëêÉÈËÊíìïîÍÌÏÎóòöôÓÒÖÔúùüûÚÙÜÛñÑçÇ'
const SIN = 'aaaaAAAAeeeeEEEEiiiiIIIIooooOOOOuuuuUUUUnNcC'
const TILDES: Record<string, string> = {}
for (let i = 0; i < CON.length; i++) TILDES[CON[i]!] = SIN[i]!

/** Quita tildes conservando la longitud, para poder cortar el texto original por índice. */
export const sinTildes = (s: string): string =>
  s.replace(/[áàäâÁÀÄÂéèëêÉÈËÊíìïîÍÌÏÎóòöôÓÒÖÔúùüûÚÙÜÛñÑçÇ]/g, (c) => TILDES[c] ?? c)

/** Colapsa cualquier serie de espacios (y saltos) a un solo espacio y recorta. */
export const colapsarEspacios = (s: string): string => s.replace(/\s+/g, ' ').trim()

export const tieneTildes = (s: string): boolean => sinTildes(s) !== s

/**
 * Ambos portales devuelven error ante comillas y signos de control en los términos.
 *
 * «?» y «&» no entran por simetría: entran porque el buscador del Gestor
 * responde 500 con ellos. Medido el 2026-10-15 contra `funajax.php`, con
 * `palabras=?`, `palabras=&` y con el signo dentro de una palabra; en cambio
 * «¿», «#» y «%» responden 200. Sin sacarlos, una búsqueda con «?» acababa en
 * un error que culpaba al portal de estar en mantenimiento.
 */
export const limpiarTermino = (s: string): string =>
  s.replace(/["'<>;%\\?&]/g, ' ').replace(/\s+/g, ' ').trim()
