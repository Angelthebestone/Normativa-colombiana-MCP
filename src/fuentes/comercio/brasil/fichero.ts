import { z } from 'zod'
import { pedirBytes } from '../../../nucleo/http/index.ts'
import { hojasXlsx, type Hoja } from '../../../nucleo/documento/xlsx.ts'
import { fechaBogota } from '../../../nucleo/fecha.ts'
import { indiceDe } from '../indice.ts'

export const QUIEN = 'fuentes oficiales de Brasil'

/** Los ficheros con nombre estable se vuelven a bajar cada día; los que llevan fecha, cuando cambia su nombre. */
export const hoy = (): string => fechaBogota()

export async function descargar(url: string): Promise<Buffer> {
  const { status, datos } = await pedirBytes(url, { accept: '*/*', efimero: true })
  if (status !== 200) throw new Error(`${new URL(url).host} respondió ${status} al pedir ${url}.`)
  return datos
}

export const hojas = async (url: string): Promise<ReadonlyArray<Hoja>> => hojasXlsx(await descargar(url), url)

/** El índice de un fichero grande: se arma con `armar` y se guarda por su revisión. */
export function indiceDeFichero<S extends z.ZodTypeAny>(clave: string, forma: S, armar: () => Promise<z.output<S>>): Promise<z.output<S>> {
  return indiceDe(clave, (x): x is z.output<S> => forma.safeParse(x).success, armar)
}

export const soloDigitos = (codigo: string): string => codigo.replaceAll('.', '')

/** Un código casa con la regla si es igual, más específico o más general que ella. */
export const casaCon = (codigo: string, regla: string): boolean => codigo.startsWith(regla) || regla.startsWith(codigo)

/** La fecha de Excel (días desde 1899-12-30) en AAAA-MM-DD; lo que no es un número se deja. */
export function fechaDeExcel(celda: string): string {
  if (!/^\d{5}$/.test(celda)) return celda
  return new Date(Date.UTC(1899, 11, 30) + Number(celda) * 86_400_000).toISOString().slice(0, 10)
}
