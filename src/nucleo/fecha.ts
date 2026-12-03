// El día de Bogotá, no el de la máquina ni el de UTC: `toISOString()` pasa al día
// siguiente a las 19:00 de Bogotá. Los timestamps técnicos (logs) siguen en UTC.

const BOGOTA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** AAAA-MM-DD en America/Bogota. */
export const fechaBogota = (instante: Date = new Date()): string => BOGOTA.format(instante)

export const anioBogota = (instante: Date = new Date()): number => Number(fechaBogota(instante).slice(0, 4))
