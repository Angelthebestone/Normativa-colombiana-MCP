import { CanarioError } from '../../../nucleo/parse/errores.ts'

export const esObjeto = (valor: unknown): valor is Record<string, unknown> =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor)

export function objetoDe(valor: unknown, que: string): Record<string, unknown> {
  if (!esObjeto(valor)) throw new CanarioError(`la relatoría de la SIC no trae ${que} como objeto`)
  return valor
}

export function textoDe(valor: unknown, que: string): string {
  if (typeof valor !== 'string' || !valor.trim()) throw new CanarioError(`la relatoría de la SIC no trae ${que}`)
  return valor.trim()
}

export const textoOpcional = (valor: unknown): string | null => {
  if (typeof valor !== 'string') return null
  const limpio = valor.trim()
  return limpio ? limpio : null
}
