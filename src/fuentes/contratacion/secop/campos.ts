/** Primitivas compartidas de campos, URLs e identificadores de SECOP II (Socrata, OCDS y ficha HTML). */
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { Monto } from '../tipos.ts'

// SECOP (Socrata y OCDS) escribe «No Definido» o «No definida» donde no hay dato: es ausencia, no un valor.
const SIN_DATO = /^no\s+definid[oa]$/i

/** Identificador de entidad SECOP II (proceso, versión o modificación, p. ej. CO1.BDOS.6888276). */
export const PATRON_ID_SECOP = /CO1\.[A-Z0-9]+\.\d+/

/** Texto colapsado de un campo SECOP, o `undefined` si falta, está vacío o dice «No Definido». */
export function texto(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  const limpio = colapsarEspacios(v)
  return limpio && !SIN_DATO.test(limpio) ? limpio : undefined
}

export const fechaDe = (v: unknown): string | undefined => texto(v)?.match(/^\d{4}-\d{2}-\d{2}/)?.[0]

export function montoDeValor(valor: number, moneda?: string): Monto {
  return { valor: String(valor), ...(moneda ? { moneda } : {}) }
}

function urlHttps(url: unknown): URL | undefined {
  if (typeof url !== 'string') return undefined
  try {
    const u = new URL(url)
    return u.protocol === 'https:' ? u : undefined
  } catch {
    return undefined
  }
}

const esHostSecop = (hostname: string): boolean => hostname === 'secop.gov.co' || hostname.endsWith('.secop.gov.co')

export function esUrlSecop(url: unknown): url is string {
  const u = urlHttps(url)
  return u !== undefined && esHostSecop(u.hostname)
}

export function esUrlOportunidadSecop(url: unknown): url is string {
  const u = urlHttps(url)
  return u !== undefined && u.hostname === 'community.secop.gov.co' && u.pathname === '/Public/Tendering/OpportunityDetail/Index'
}

type CamposLimpiables<T extends object> = { readonly [K in keyof T]-?: T[K] | undefined }
type SinIndefinidos<T extends object> = { readonly [K in keyof T]?: (T[K] | undefined) & ({} | null) }

// `exactOptionalPropertyTypes` prohíbe `undefined` explícito en opcionales: se copian solo los definidos.
export function limpiar<T extends object>(campos: CamposLimpiables<T>): SinIndefinidos<T> | undefined {
  const out: { -readonly [K in keyof T]?: CamposLimpiables<T>[K] & ({} | null) } = {}
  let alguno = false
  for (const clave in campos) {
    const valor = campos[clave]
    if (valor !== undefined) {
      out[clave] = valor
      alguno = true
    }
  }
  return alguno ? out : undefined
}
