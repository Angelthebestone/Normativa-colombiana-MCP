import { pendiente } from './pendiente.ts'
import type { Mercado, PortalMercado } from './tipos.ts'
import { UE } from './ue/index.ts'

export * from './tipos.ts'

export const PORTALES_COMERCIO: Readonly<Record<Mercado, PortalMercado>> = {
  eeuu: pendiente({ mercado: 'eeuu', clave: 'hts', nombre: 'USITC — Harmonized Tariff Schedule', portal: 'https://hts.usitc.gov/' }),
  ue: UE,
  china: pendiente({ mercado: 'china', clave: 'mof_china', nombre: 'Ministerio de Finanzas de China — Arancel', portal: 'https://gss.mof.gov.cn/gzdt/zhengcefabu/' }),
  mexico: pendiente({ mercado: 'mexico', clave: 'snice', nombre: 'Secretaría de Economía de México — SNICE', portal: 'https://www.snice.gob.mx/cs/avi/snice/home.html' }),
  brasil: pendiente({ mercado: 'brasil', clave: 'siscomex', nombre: 'Gobierno de Brasil — Siscomex, Gecex y Receita', portal: 'https://www.gov.br/siscomex/pt-br' }),
}
