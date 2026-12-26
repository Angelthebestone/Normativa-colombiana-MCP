import { mesDe, NOMBRES_DE_MES } from '../fecha.ts'

export type CitaOficial = { readonly cita: string; readonly faltan: ReadonlyArray<string> }

type DatosDeCita = {
  readonly titulo: string
  readonly fechas: Readonly<Record<string, string>>
}

const RE_TITULO = /^\s*([A-Za-zÁÉÍÓÚÑáéíóúñ]+(?:\s+[A-Za-zÁÉÍÓÚÑáéíóúñ]+)?)\s+(\d[\d.-]*)\s+de\s+(\d{4})/i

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

const CONSTITUCION = /^constituci[oó]n pol[ií]tica\b/i
const NOMBRE_CONSTITUCION = 'Constitución Política de Colombia'

// Solo la de 1991 se cita sin año: la de 1886 con ese nombre se tomaría por la actual.
export function nombreCanonico(titulo: string): string {
  if (!CONSTITUCION.test(titulo.trim())) return titulo
  const anio = /\b1[89]\d{2}\b/.exec(titulo)?.[0] ?? '1991'
  return anio === '1991' ? NOMBRE_CONSTITUCION : `Constitución Política de ${anio}`
}

export function citaNorma(datos: DatosDeCita): CitaOficial | undefined {
  const titulo = datos.titulo.replace(/\s+/g, ' ').trim()
  if (!titulo) return undefined
  if (CONSTITUCION.test(titulo)) return { cita: nombreCanonico(titulo), faltan: [] }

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
