import { esFechaIso } from '../../nucleo/fecha.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import type { Corte, Crudo } from './esquema.ts'

/** Un pedido ya validado: qué modo anuncia y cómo se escribe. Una lista que acaba leyendo la única devuelve su lectura. */
export type Pedido = {
  readonly clase: 'lista' | 'lectura' | 'citada_por'
  readonly cabecera?: boolean
  readonly escribir: () => Promise<string | { readonly lectura: string }>
}

type Campo = keyof Crudo

export const CAMPOS_DE_LECTURA: ReadonlyArray<Campo> = ['seccion', 'buscar', 'desde', 'limite_caracteres', 'notas', 'cabecera', 'exacto']

export const puestos = (r: Crudo, campos: ReadonlyArray<Campo>): Campo[] => campos.filter((k) => r[k] !== undefined)

/** Rechaza los campos que ese modo no usa, con la alternativa. */
export function soloAdmite(r: Crudo, corte: Corte, modo: string, permitidos: ReadonlyArray<Campo>, alternativa: string): void {
  const sobran = (Object.keys(r) as Campo[]).filter((k) => r[k] !== undefined && k !== 'corte' && !permitidos.includes(k))
  exigir(!sobran.length, `«${sobran.join('», «')}» no ${sobran.length === 1 ? 'aplica' : 'aplican'} a ${modo} con corte="${corte}". ${alternativa}`)
}

export function anioDe(valor: string, campo: string): string {
  const anio = valor.trim()
  exigir(/^\d{4}$/.test(anio), `«${campo}» va como año de cuatro dígitos (por ejemplo 2015): recibí «${valor}».`)
  return anio
}

export function fechaDe(valor: string | undefined, campo: 'desde' | 'hasta'): string | undefined {
  const fecha = valor?.trim()
  if (fecha === undefined || /^\d{4}$/.test(fecha)) return fecha && `${fecha}-${campo === 'desde' ? '01-01' : '12-31'}`
  exigir(esFechaIso(fecha), `«${campo}» va como fecha AAAA-MM-DD que exista o año AAAA (por ejemplo 2024-01-31 o 2024): recibí «${valor}».`)
  return fecha
}

/** Las palabras sin las comillas que piden frase exacta. */
export function palabrasDe(palabras: string): { readonly texto: string; readonly comillas: boolean } {
  const entre = /^["«“](.+)["»”]$/s.exec(palabras.trim())?.[1]
  return { texto: (entre ?? palabras).trim(), comillas: entre !== undefined }
}

export const conAvisos = (avisos: ReadonlyArray<string>, texto: string): string => (avisos.length ? `${avisos.join('\n')}\n\n${texto}` : texto)

export const recortado = (texto: string, maximo: number): string => (texto.length > maximo ? `${texto.slice(0, maximo)}…` : texto)
