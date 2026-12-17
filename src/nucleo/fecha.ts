import { ArgumentoInvalidoError } from './parse/errores.ts'
// Día en America/Bogota: toISOString() pasa al día siguiente a las 19:00.
import { sinTildes } from './parse/texto.ts'

const BOGOTA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export const fechaBogota = (instante: Date = new Date()): string => BOGOTA.format(instante)

export const anioBogota = (instante: Date = new Date()): number => Number(fechaBogota(instante).slice(0, 4))

/** Si «AAAA-MM-DD» es un día del calendario; «2024-02-31» no lo es aunque `Date.parse` la desborde a marzo. @example esFechaIso('2024-02-29') // true */
export function esFechaIso(valor: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor)
  if (!m) return false
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(Date.UTC(anio, mes - 1, dia))
  return d.getUTCFullYear() === anio && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia
}

/** Los meses como los escribe una norma: en minúscula y en el orden del calendario. */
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

// «setiembre» es variante corriente en los encabezados y las fichas que se citan.
const MESES: Record<string, number> = {
  ...Object.fromEntries(NOMBRES_DE_MES.map((nombre, i) => [nombre, i + 1])),
  setiembre: 9,
}

export const mesDe = (nombre: string): number | undefined => MESES[sinTildes(nombre).trim().toLowerCase()]

const esAnio = (valor: string): boolean => /^\d{4}$/.test(valor)

/** El año pedido, sin espacios, o "" si no se pidió; un año mal escrito es un argumento inválido y aborta la cascada. */
export function exigirAnio(valor: string | undefined): string {
  const anio = valor?.trim() ?? ''
  if (anio && !esAnio(anio)) throw new ArgumentoInvalidoError(mensajeAnioInvalido(anio))
  return anio
}

/** El mismo rechazo para todo año mal escrito: el llamante decide con qué clase de error lo lanza. */
const mensajeAnioInvalido = (valor: string): string =>
  `Año inválido: "${valor}". Usa cuatro dígitos, p.ej. "2024".`

/**
 * El primer año de cuatro dígitos del texto (1900-2099), o "" si no hay.
 *
 * @example primerAnio('Resolución 174 de 2021') // '2021'
 */
export const primerAnio = (texto: string): string => /\b((?:19|20)\d{2})\b/.exec(texto)?.[1] ?? ''
