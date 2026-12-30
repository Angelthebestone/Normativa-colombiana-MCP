import { sinTildes } from './parse/texto.ts'

// Colombia es UTC-5 fijo desde el 7 de febrero de 1993; crear un formateador con zona horaria costaba ~28 ms de arranque (medido el 2026-12-29).
const SIN_HORARIO_DE_VERANO = Date.UTC(1993, 1, 8)
const CINCO_HORAS_MS = 5 * 60 * 60 * 1000
let historico: Intl.DateTimeFormat | undefined

export function fechaBogota(instante: Date = new Date()): string {
  const ms = instante.getTime()
  if (ms >= SIN_HORARIO_DE_VERANO) return new Date(ms - CINCO_HORAS_MS).toISOString().slice(0, 10)
  historico ??= new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' })
  return historico.format(instante)
}

export const anioBogota = (instante: Date = new Date()): number => Number(fechaBogota(instante).slice(0, 4))

export const esFechaIso = (valor: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(Date.parse(valor)) && new Date(valor).toISOString().startsWith(valor)

/** @example diaDe('2026-01-15T00:00:00.000') // '2026-01-15' */
export const diaDe = (v: unknown): string | undefined => (typeof v === 'string' ? /^\d{4}-\d{2}-\d{2}/.exec(v.trim())?.[0] : undefined)

export const NOMBRES_DE_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const

const MESES: Record<string, number> = {
  ...Object.fromEntries(NOMBRES_DE_MES.map((nombre, i) => [nombre, i + 1])),
  setiembre: 9,
}

export const mesDe = (nombre: string): number | undefined => MESES[sinTildes(nombre).trim().toLowerCase()]

export const primerAnio = (texto: string): string => /\b((?:19|20)\d{2})\b/.exec(texto)?.[1] ?? ''

const isoDe = (anio: string, mes: string | number, dia: string): string => `${anio}-${String(mes).padStart(2, '0')}-${dia.padStart(2, '0')}`

/** @example fechaDmy('Expedida el 5/01/2026') // '2026-01-05' */
export function fechaDmy(texto: string): string {
  const m = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(texto)
  return m ? isoDe(m[3]!, m[2]!, m[1]!) : ''
}

/** @example dmyDe('2026-01-05') // '05/01/2026' */
export const dmyDe = (iso: string): string => iso.split('-').reverse().join('/')

/** @example fechaEscrita('15 de enero de 2026') // '2026-01-15' */
export function fechaEscrita(texto: string): string {
  const m = /(\d{1,2})\s+(?:de\s+)?([a-záéíóúñ]+)\s+(?:de\s+)?((?:19|20)\d{2})/i.exec(texto)
  const mes = mesDe(m?.[2] ?? '')
  return m && mes ? isoDe(m[3]!, mes, m[1]!) : ''
}
