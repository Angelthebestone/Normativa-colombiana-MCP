import { mesDe, NOMBRES_DE_MES } from '../fecha.ts'

/** Cita formal solo con lo que publica la ficha: lo que falta se declara en `faltan`, no se completa. */
export type CitaOficial = { readonly cita: string; readonly faltan: ReadonlyArray<string> }

type DatosDeCita = {
  readonly titulo: string
  readonly fechas: Readonly<Record<string, string>>
}

const RE_TITULO = /^\s*([A-Za-zÁÉÍÓÚÑáéíóúñ]+(?:\s+[A-Za-zÁÉÍÓÚÑáéíóúñ]+)?)\s+(\d[\d.-]*)\s+de\s+(\d{4})/i

// Solo se reescribe lo que la fuente publica en versal: bajar el resto convertiría el acrónimo CREG en «Creg».
const enTitulo = (s: string): string => {
  const t = s.trim()
  if (/[a-záéíóúñ]/.test(t)) return t
  return t.toLowerCase().replace(/(^|\s)([a-záéíóúñ])/g, (_, espacio: string, letra: string) => `${espacio}${letra.toUpperCase()}`)
}

const mesNombre = (n: number): string => (n >= 1 && n <= 12 ? NOMBRES_DE_MES[n - 1]! : '')

const diaDelMes = (mes: number, dia: number): string => {
  const nombre = mesNombre(mes)
  return nombre ? `${nombre} ${dia}` : ''
}

/** La fecha como la escriben las normas, «septiembre 23»; "" si no se reconoce, para tratarla como ausente. */
function fechaDeCita(valor: string): string {
  const t = valor.trim()
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t)
  if (iso) return diaDelMes(Number(iso[2]), Number(iso[3]))
  const suin = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t)
  if (suin) return diaDelMes(Number(suin[2]), Number(suin[1]))
  const palabras = /^(?:[^\s,]+,\s*)?(\d{1,2})\s+de\s+([a-záéíóúñ]+)(?:\s+de\s+(\d{4}))?$/i.exec(t)
  if (!palabras) return ''
  const mes = mesDe(palabras[2] ?? '')
  return mes === undefined ? '' : diaDelMes(mes, Number(palabras[1]))
}

// Medido el 2026-12-15: el Gestor la titula «Constitución Política 1 de 1991 Asamblea Nacional Constituyente»,
// con fecha «enero 1»; se cita por su nombre, sin número ni esa fecha.
const CONSTITUCION = /^constituci[oó]n pol[ií]tica\b/i
const NOMBRE_CONSTITUCION = 'Constitución Política de Colombia'

/**
 * El nombre con que se cita la norma: la Constitución por su nombre; el resto, el título de la fuente.
 *
 * @example nombreCanonico('Constitución Política 1 de 1991 Asamblea Nacional Constituyente') // 'Constitución Política de Colombia'
 */
export const nombreCanonico = (titulo: string): string => (CONSTITUCION.test(titulo.trim()) ? NOMBRE_CONSTITUCION : titulo)

/** «Ley 909 de 2004 (septiembre 23), Diario Oficial No. 45.680»; `null` sin título: sin norma no hay cita. */
export function citaNorma(datos: DatosDeCita): CitaOficial | null {
  const titulo = datos.titulo.replace(/\s+/g, ' ').trim()
  if (!titulo) return null
  if (CONSTITUCION.test(titulo)) return { cita: NOMBRE_CONSTITUCION, faltan: [] }

  const m = RE_TITULO.exec(titulo)
  const identificador = m ? `${enTitulo(m[1]!)} ${m[2]!} de ${m[3]!}` : titulo
  const faltan = ['entidad expedidora']

  const expedicion = fechaDeCita(datos.fechas['Fecha de Expedición'] ?? '')
  if (!expedicion) faltan.push('fecha de expedición')

  const diario = /Diario Oficial\s+(?:No\.?|N[°º]\.?|N\.)?\s*(\d[\d.]*)/i.exec(datos.fechas['Medio de Publicación'] ?? '')?.[1] ?? ''
  if (!diario) faltan.push('Diario Oficial')

  const partes = [
    `${identificador}${expedicion ? ` (${expedicion})` : ''}`,
    diario ? `Diario Oficial No. ${diario}` : '',
  ].filter(Boolean)
  return { cita: partes.join(', '), faltan }
}
