const CON_TILDE = 'áàäâÁÀÄÂéèëêÉÈËÊíìïîÍÌÏÎóòöôÓÒÖÔúùüûÚÙÜÛñÑçÇ'
const SIN_TILDE = 'aaaaAAAAeeeeEEEEiiiiIIIIooooOOOOuuuuUUUUnNcC'
const TILDES: Record<string, string> = {}
for (let i = 0; i < CON_TILDE.length; i++) TILDES[CON_TILDE[i]!] = SIN_TILDE[i]!

const CON_TILDE_EN = new RegExp(`[${CON_TILDE}]`, 'g')

export const sinTildes = (s: string): string => s.replace(CON_TILDE_EN, (c) => TILDES[c] ?? c)

export const colapsarEspacios = (s: string): string => s.replace(/\s+/g, ' ').trim()

export const paraComparar = (s: string): string => sinTildes(s).toLowerCase().trim()

export const tieneTildes = (s: string): boolean => sinTildes(s) !== s

export const limpiarTermino = (s: string): string =>
  s.replace(/["'<>;%\\?&]/g, ' ').replace(/\s+/g, ' ').trim()

export const aplanar = (s: string): string => (' ' + s).slice(1)

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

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

export const textoDeFragmento = (s: string): string => colapsarEspacios(decodificarEntidades(s.replace(/<[^<>]+>/g, ' ')))
