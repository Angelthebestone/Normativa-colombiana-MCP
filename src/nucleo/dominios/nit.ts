import { ArgumentoInvalidoError } from '../parse/errores.ts'

export type Nit = string & { readonly __marca: 'Nit' }

export type FiltroIdentidad =
  | { readonly clase: 'nit'; readonly nit: Nit }
  | { readonly clase: 'nombre'; readonly nombre: string }

const PESOS_DV = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71] as const
const DIGITOS_MINIMOS = 6
const DIGITOS_MAXIMOS = 15
const LETRAS_MINIMAS_NOMBRE = 4
const LARGO_MAXIMO_NOMBRE = 120

const FORMATO =
  'Un NIT son solo dígitos, con puntos, espacios o guion y el dígito de verificación opcional ' +
  '(ej. "890.201.222-0" o "890201222"); un nombre necesita al menos 4 letras (ej. "Municipio de Bucaramanga").'

export function digitoDeVerificacion(base: string): number {
  const digitos = [...base].reverse()
  const suma = digitos.reduce((t, c, i) => t + Number(c) * (PESOS_DV[i] ?? 0), 0)
  const resto = suma % 11
  return resto < 2 ? resto : 11 - resto
}

export const baseDeNit = (nit: Nit): string => nit.split('-')[0] ?? nit

export function dvEscrito(nit: Nit): number | undefined {
  const dv = nit.split('-')[1]
  return dv === undefined ? undefined : Number(dv)
}

function nitDe(campo: string, valor: string): Nit {
  const partes = valor.replace(/^nit\.?\s*/i, '').trim().split('-')
  const base = (partes[0] ?? '').replace(/[.\s]/g, '')
  const dv = partes[1]?.trim()
  const valido =
    partes.length <= 2 &&
    /^\d+$/.test(base) &&
    base.length >= DIGITOS_MINIMOS &&
    base.length <= DIGITOS_MAXIMOS &&
    (dv === undefined || /^\d$/.test(dv))
  if (!valido) throw new ArgumentoInvalidoError(`"${campo}": «${valor}» no es un NIT válido. ${FORMATO}`)
  return (dv === undefined ? base : `${base}-${dv}`) as Nit
}

export function filtroDeIdentidad(campo: string, valor: string): FiltroIdentidad {
  const limpio = valor.trim().replace(/\s+/g, ' ')
  if (/^(nit\.?\s*)?[\d.\s-]+$/i.test(limpio)) return { clase: 'nit', nit: nitDe(campo, limpio) }
  const letras = (limpio.match(/\p{L}/gu) ?? []).length
  if (letras < LETRAS_MINIMAS_NOMBRE || limpio.length > LARGO_MAXIMO_NOMBRE) {
    throw new ArgumentoInvalidoError(`"${campo}": «${valor}» no es un NIT ni un nombre buscable. ${FORMATO}`)
  }
  return { clase: 'nombre', nombre: limpio }
}
