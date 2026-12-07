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

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/**
 * Las entidades HTML corrientes (nombradas, decimales y hexadecimales) de un texto; una que no conoce se deja como está.
 *
 * @example decodificarEntidades('Resoluci&#243;n &amp; Decreto') // 'Resolución & Decreto'
 */
export function decodificarEntidades(s: string): string {
  return s.replace(/&(#[0-9]+|#[xX][0-9a-fA-F]+|amp|lt|gt|quot|apos|nbsp);/g, (m, e: string) => {
    if (e.startsWith('#')) {
      const hex = e[1] === 'x' || e[1] === 'X'
      const n = Number.parseInt(e.slice(hex ? 2 : 1), hex ? 16 : 10)
      return Number.isInteger(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m
    }
    return ENTIDADES[e] ?? m
  })
}

/**
 * El texto de un fragmento de HTML suelto (un campo de un JSON del portal): sin etiquetas y con las entidades decodificadas.
 *
 * @example textoDeFragmento('<p>Ley&nbsp;1581</p>') // 'Ley 1581'
 */
export const textoDeFragmento = (s: string): string => colapsarEspacios(decodificarEntidades(s.replace(/<[^<>]+>/g, ' ')))
