import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { leerUrl } from '../../../nucleo/url.ts'

const SIN_DATO = /^no\s+definid[oa]$/i

export const ID_CONTRATO = /^CO1\.PCCNTR\.\d+$/

export function texto(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  const limpio = colapsarEspacios(v)
  return limpio && !SIN_DATO.test(limpio) ? limpio : undefined
}

export const fechaDe = (v: unknown): string | undefined => texto(v)?.match(/^\d{4}-\d{2}-\d{2}/)?.[0]

/** @example valorLegible('1234567.50') // '1.234.567,50' */
export function valorLegible(valor: string): string {
  const [entero = '', decimales] = valor.split('.')
  const agrupado = entero.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return decimales && /[1-9]/.test(decimales) ? `${agrupado},${decimales}` : agrupado
}

const secopDe = (url: unknown): URL | undefined => {
  const u = typeof url === 'string' ? leerUrl(url) : undefined
  return u?.protocol === 'https:' && (u.hostname === 'secop.gov.co' || u.hostname.endsWith('.secop.gov.co')) ? u : undefined
}

export const esUrlSecop = (url: unknown): url is string => secopDe(url) !== undefined

export function esUrlOportunidad(url: unknown): url is string {
  const u = secopDe(url)
  return u?.hostname === 'community.secop.gov.co' && u.pathname === '/Public/Tendering/OpportunityDetail/Index'
}
