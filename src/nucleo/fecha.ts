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

const MESES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9,
  octubre: 10, noviembre: 11, diciembre: 12,
}

export const mesDe = (nombre: string): number | undefined => MESES[sinTildes(nombre).trim().toLowerCase()]
