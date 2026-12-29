import { ArgumentoInvalidoError } from '../parse/errores.ts'
import { sinTildes } from '../parse/texto.ts'

export type Nit = string & { readonly __marca: 'Nit' }

export type FiltroIdentidad =
  | { readonly clase: 'nit'; readonly nit: Nit; readonly sinCerosDe?: string }
  | { readonly clase: 'nombre'; readonly nombre: string }

const PESOS_DV = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71] as const
const DIGITOS_MINIMOS = 6
const DIGITOS_MAXIMOS = 15
const LETRAS_MINIMAS_NOMBRE = 4
const LARGO_MAXIMO_NOMBRE = 120

const FORMATO = 'Un NIT son solo dígitos, con puntos, espacios o guion y el dígito de verificación opcional (ej. "890.201.222-0" o "890201222")'

export function digitoDeVerificacion(base: string): number {
  const digitos = [...base].reverse()
  const suma = digitos.reduce((t, c, i) => t + Number(c) * (PESOS_DV[i] ?? 0), 0)
  const resto = suma % 11
  return resto < 2 ? resto : 11 - resto
}

/** Si el número tiene la forma del NIT de una persona jurídica: la DIAN las numera con nueve cifras desde 800 millones; el de un comerciante es su cédula. */
export const tieneFormaDeSociedad = (nit: string): boolean => /^[89]\d{8}$/.test(nit)

/** Si el NIT es sin duda de una sociedad: nueve cifras que no cuadran como cédula de ocho más su dígito, o diez con el dígito correcto. */
export function esNitDeSociedad(valor: string): boolean {
  const cifras = valor.replace(/\D/g, '')
  const base = cifras.slice(0, 9)
  if (!tieneFormaDeSociedad(base)) return false
  if (cifras.length === 10) return digitoDeVerificacion(base) === Number(cifras[9])
  return cifras.length === 9 && digitoDeVerificacion(cifras.slice(0, 8)) !== Number(cifras[8])
}

// Solo marcas que un nombre de persona no lleva: ante la duda, no se muestra.
const FORMA_JURIDICA =
  /(?:^|[\s,(])(?:S\.? ?A\.? ?S\.?|S\.A\.?|S\.C\.A\.?|S\. ?EN ?C\.?|LTDA|LIMITADA|LIMITED|LTD|INC|L\.?L\.?C|CORP|CORPORATION|CORPORACION|COMPANY|COMPANIA|& ?CIA|Y CIA|GMBH|B\.V|N\.V|S\.P\.A|S\.L|PLC|PTY|FUNDACION|UNIVERSIDAD|UNIVERSITY|INSTITUTO|ASOCIACION|COOPERATIVA|FEDERACION|MINISTERIO|MUNICIPIO|DEPARTAMENTO|EMPRESA|SOCIEDAD|INDUSTRIAS?|LABORATORIOS|GROUP|GRUPO|HOLDINGS?|CONSORCIO|CAMARA DE COMERCIO|E\.S\.P)(?=$|[\s.,)])|\sS A(?: S)?$/

/** Si el nombre publicado es sin duda el de una persona jurídica. Ejemplo: `esPersonaJuridica('Bavaria & Cía. S.C.A.')` → true. */
export const esPersonaJuridica = (nombre: string): boolean => FORMA_JURIDICA.test(sinTildes(nombre).toUpperCase().trim())

export const baseDeNit = (nit: Nit): string => nit.split('-')[0] ?? nit

export function dvEscrito(nit: Nit): number | undefined {
  const dv = nit.split('-')[1]
  return dv === undefined ? undefined : Number(dv)
}

/** Si se quitaron ceros iniciales para interpretar un NIT de sociedad, devuelve la nota explicativa. */
export const avisoNitSinCeros = (escrito: string, nit: Nit): string | undefined => {
  const crudo = escrito.replace(/^nit\.?\s*/i, '').trim().split('-')[0]?.replace(/[.\s]/g, '') ?? ''
  const base = baseDeNit(nit)
  return crudo !== base && crudo.replace(/^0+/, '') === base ? `se quitaron ceros iniciales de ${escrito.trim()} y se interpretó como NIT de sociedad ${nit}` : undefined
}

export function nitDe(campo: string, valor: string): Nit {
  const partes = valor.replace(/^nit\.?\s*/i, '').trim().split('-')
  const crudo = (partes[0] ?? '').replace(/[.\s]/g, '')
  const sinCeros = crudo.replace(/^0+/, '')
  // Solo quita ceros iniciales cuando lo que queda tiene forma inequívoca de NIT de sociedad.
  const base = sinCeros !== crudo && tieneFormaDeSociedad(sinCeros) ? sinCeros : crudo
  const dv = partes[1]?.trim()
  const valido =
    partes.length <= 2 &&
    /^\d+$/.test(base) &&
    base.length >= DIGITOS_MINIMOS &&
    base.length <= DIGITOS_MAXIMOS &&
    (dv === undefined || /^\d$/.test(dv))
  if (!valido) throw new ArgumentoInvalidoError(`"${campo}": «${valor}» no es un NIT válido. ${FORMATO}. No se consultó ningún portal.`)
  // Un NIT de sociedad copiado con el dígito pegado se separa: los portales guardan la base.
  if (dv === undefined && base.length === 10 && esNitDeSociedad(base)) return `${base.slice(0, 9)}-${base[9]}` as Nit
  return (dv === undefined ? base : `${base}-${dv}`) as Nit
}

export function filtroDeIdentidad(campo: string, valor: string): FiltroIdentidad {
  const limpio = valor.trim().replace(/\s+/g, ' ')
  if (/^(nit\.?\s*)?[\d.\s-]+$/i.test(limpio)) {
    const nit = nitDe(campo, limpio)
    return avisoNitSinCeros(limpio, nit) ? { clase: 'nit', nit, sinCerosDe: limpio } : { clase: 'nit', nit }
  }
  const letras = (limpio.match(/\p{L}/gu) ?? []).length
  if (letras < LETRAS_MINIMAS_NOMBRE || limpio.length > LARGO_MAXIMO_NOMBRE) {
    throw new ArgumentoInvalidoError(`"${campo}": «${valor}» no es un NIT ni un nombre buscable. ${FORMATO}; un nombre necesita al menos 4 letras (ej. "Municipio de Bucaramanga").`)
  }
  return { clase: 'nombre', nombre: limpio }
}
