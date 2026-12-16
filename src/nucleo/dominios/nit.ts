/** El NIT colombiano como identificador con marca y el filtro de identidad (nombre o NIT) de los dominios. */
import { ArgumentoInvalidoError } from '../parse/errores.ts'

/** Base del NIT sin puntuación, con su dígito de verificación si el usuario lo escribió: «890201222» o «890201222-0». */
export type Nit = string & { readonly __marca: 'Nit' }

/** Lo que un filtro `entidad` o `contratista` significa una vez leído en la frontera. */
export type FiltroIdentidad =
  | { readonly clase: 'nit'; readonly nit: Nit }
  | { readonly clase: 'nombre'; readonly nombre: string }

// Pesos de la DIAN (Orden Administrativa 4 de 1989) del dígito menos significativo al más.
const PESOS_DV = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71] as const
const DIGITOS_MINIMOS = 6
const DIGITOS_MAXIMOS = 15
// Un nombre de tres letras casa con medio registro de SECOP (5,7 millones de filas el 2026-12-15): no es un filtro.
const LETRAS_MINIMAS_NOMBRE = 4
const LARGO_MAXIMO_NOMBRE = 120

const FORMATO =
  'Un NIT son solo dígitos, con puntos, espacios o guion y el dígito de verificación opcional ' +
  '(ej. "890.201.222-0" o "890201222"); un nombre necesita al menos 4 letras (ej. "Municipio de Bucaramanga").'

/** Dígito de verificación de la DIAN. O(n) en los dígitos de la base. */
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

/**
 * Lee `entidad` o `contratista`: dígitos con puntuación son un NIT; texto con letras, un nombre.
 * @example filtroDeIdentidad('entidad', '890.201.222-0') // { clase: 'nit', nit: '890201222-0' }
 */
export function filtroDeIdentidad(campo: string, valor: string): FiltroIdentidad {
  const limpio = valor.trim().replace(/\s+/g, ' ')
  if (/^(nit\.?\s*)?[\d.\s-]+$/i.test(limpio)) return { clase: 'nit', nit: nitDe(campo, limpio) }
  const letras = (limpio.match(/\p{L}/gu) ?? []).length
  if (letras < LETRAS_MINIMAS_NOMBRE || limpio.length > LARGO_MAXIMO_NOMBRE) {
    throw new ArgumentoInvalidoError(`"${campo}": «${valor}» no es un NIT ni un nombre buscable. ${FORMATO}`)
  }
  return { clase: 'nombre', nombre: limpio }
}
