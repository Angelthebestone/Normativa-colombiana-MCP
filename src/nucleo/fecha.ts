import { ArgumentoInvalidoError } from './parse/errores.ts'
import { sinTildes } from './parse/texto.ts'

const BOGOTA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export const fechaBogota = (instante: Date = new Date()): string => BOGOTA.format(instante)

export const anioBogota = (instante: Date = new Date()): number => Number(fechaBogota(instante).slice(0, 4))

export function esFechaIso(valor: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor)
  if (!m) return false
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(Date.UTC(anio, mes - 1, dia))
  return d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
}

export const NOMBRES_DE_MES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const

const MESES: Record<string, number> = {
  ...Object.fromEntries(NOMBRES_DE_MES.map((nombre, i) => [nombre, i + 1])),
  setiembre: 9,
}

export const mesDe = (nombre: string): number | undefined => MESES[sinTildes(nombre).trim().toLowerCase()]

const esAnio = (valor: string): boolean => /^\d{4}$/.test(valor)

export function exigirAnio(valor: string | undefined): string {
  const anio = valor?.trim() ?? ''
  if (anio && !esAnio(anio)) throw new ArgumentoInvalidoError(mensajeAnioInvalido(anio))
  return anio
}

const mensajeAnioInvalido = (valor: string): string =>
  `Año inválido: "${valor}". Usa cuatro dígitos, p.ej. "2024".`

export const primerAnio = (texto: string): string => /\b((?:19|20)\d{2})\b/.exec(texto)?.[1] ?? ''
