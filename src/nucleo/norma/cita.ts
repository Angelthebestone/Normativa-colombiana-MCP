import { mesDe } from '../fecha.ts'

/**
 * La cita formal de una norma, compuesta solo con lo que publica su ficha: el
 * identificador («Ley 909 de 2004») sale del título y la fecha de expedición y
 * el número del Diario Oficial, de los campos de la ficha. Nada se deduce: lo
 * que la ficha no trae se declara en `faltan` y no se completa.
 *
 * La entidad expedidora se omite a propósito: solo consta en la prosa del
 * encabezado y su forma cambia demasiado («EL CONGRESO DE COLOMBIA», «EL
 * PRESIDENTE DE LA REPÚBLICA DE COLOMBIA», medido el 2026-09-28 en la rama
 * anterior), así que se declara en `faltan` en vez de leerla del texto.
 */
export type CitaOficial = { readonly cita: string; readonly faltan: ReadonlyArray<string> }

export type DatosDeCita = {
  readonly titulo: string
  readonly fechas: Readonly<Record<string, string>>
}

const MESES = [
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

/** El encabezado de la norma, si el título trae tipo, número y año: «Resolución 174 de 2021». */
const RE_TITULO = /^\s*([A-Za-zÁÉÍÓÚÑáéíóúñ]+(?:\s+[A-Za-zÁÉÍÓÚÑáéíóúñ]+)?)\s+(\d[\d.-]*)\s+de\s+(\d{4})/i

// El rótulo tal como se cita. Solo se reescribe lo que la fuente publica en versal: en un rótulo
// ya capitalizado, bajar el resto convertiría el acrónimo CREG en «Creg».
const enTitulo = (s: string): string => {
  const t = s.trim()
  if (/[a-záéíóúñ]/.test(t)) return t
  return t.toLowerCase().replace(/(^|\s)([a-záéíóúñ])/g, (_, espacio: string, letra: string) => `${espacio}${letra.toUpperCase()}`)
}

const mesNombre = (n: number): string => (n >= 1 && n <= 12 ? MESES[n - 1]! : '')

const diaDelMes = (mes: number, dia: number): string => {
  const nombre = mesNombre(mes)
  return nombre ? `${nombre} ${dia}` : ''
}

/**
 * La fecha como la escriben las normas en su encabezado, «septiembre 23»: el año
 * ya va en «Ley 909 de 2004». Acepta la ISO, la que viene en palabras («23 de
 * septiembre de 2004», con o sin el día de la semana delante) y la que publica
 * SUIN en su ficha (DD/MM/AAAA). Devuelve "" si no reconoce la fecha, para que
 * quien llame la trate como ausente en vez de imprimirla cruda.
 */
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

/**
 * `Ley 909 de 2004 (septiembre 23), Diario Oficial No. 45.680`, con lo que la
 * ficha no trae declarado aparte. Devuelve `null` sin título: sin norma no hay
 * cita, y un texto armado con el vacío afirmaría una identidad que no consta.
 */
export function citaNorma(datos: DatosDeCita): CitaOficial | null {
  const titulo = datos.titulo.replace(/\s+/g, ' ').trim()
  if (!titulo) return null

  const m = RE_TITULO.exec(titulo)
  const identificador = m ? `${enTitulo(m[1]!)} ${m[2]!} de ${m[3]!}` : titulo
  const faltan = ['entidad expedidora']

  const expedicion = fechaDeCita(datos.fechas['Fecha de Expedición'] ?? '')
  if (!expedicion) faltan.push('fecha de expedición')

  const diario = /Diario Oficial\s+([\d.]+)/i.exec(datos.fechas['Medio de Publicación'] ?? '')?.[1] ?? ''
  if (!diario) faltan.push('Diario Oficial')

  const partes = [
    `${identificador}${expedicion ? ` (${expedicion})` : ''}`,
    diario ? `Diario Oficial No. ${diario}` : '',
  ].filter(Boolean)
  return { cita: partes.join(', '), faltan }
}
