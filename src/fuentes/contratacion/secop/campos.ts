import { leerUrl } from '../../../nucleo/url.ts'

export const ID_CONTRATO = /^CO1\.PCCNTR\.\d+$/

const secopDe = (url: unknown): URL | undefined => {
  const u = typeof url === 'string' ? leerUrl(url) : undefined
  return u?.protocol === 'https:' && (u.hostname === 'secop.gov.co' || u.hostname.endsWith('.secop.gov.co')) ? u : undefined
}

export const esUrlSecop = (url: unknown): url is string => secopDe(url) !== undefined

export function esUrlOportunidad(url: unknown): url is string {
  const u = secopDe(url)
  return u?.hostname === 'community.secop.gov.co' && u.pathname === '/Public/Tendering/OpportunityDetail/Index'
}
