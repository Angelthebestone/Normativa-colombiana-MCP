import { decodeHTMLStrict } from 'entities/lib/decode.js'

const CON_TILDE = 'áàäâÁÀÄÂéèëêÉÈËÊíìïîÍÌÏÎóòöôÓÒÖÔúùüûÚÙÜÛñÑçÇ'
const SIN_TILDE = 'aaaaAAAAeeeeEEEEiiiiIIIIooooOOOOuuuuUUUUnNcC'
const TILDES: Record<string, string> = {}
for (let i = 0; i < CON_TILDE.length; i++) TILDES[CON_TILDE[i]!] = SIN_TILDE[i]!

const CON_TILDE_EN = new RegExp(`[${CON_TILDE}]`, 'g')

export const sinTildes = (s: string): string => s.replace(CON_TILDE_EN, (c) => TILDES[c] ?? c)

export const colapsarEspacios = (s: string): string => s.replace(/\s{2,}|[^\S ]/g, ' ').trim()

export const paraComparar = (s: string): string => sinTildes(s).toLowerCase().trim()

export const limpiarTermino = (s: string): string =>
  s.replace(/["'<>;%\\?&]/g, ' ').replace(/\s+/g, ' ').trim()

export const decodificarEntidades = (s: string): string => (s.includes('&') ? decodeHTMLStrict(s).replaceAll('\u00a0', ' ') : s)

export const textoDeFragmento = (s: string): string => colapsarEspacios(decodificarEntidades(s.replace(/<[^<>]+>/g, ' ')))
