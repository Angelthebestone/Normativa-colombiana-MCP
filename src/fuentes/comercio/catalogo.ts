import { BRASIL } from './brasil/index.ts'
import { CHINA } from './china/index.ts'
import { EEUU } from './eeuu/index.ts'
import { MEXICO } from './mexico/index.ts'
import type { Mercado, PortalMercado } from './tipos.ts'
import { UE } from './ue/index.ts'

export * from './tipos.ts'

export const PORTALES_COMERCIO: Readonly<Record<Mercado, PortalMercado>> = {
  eeuu: EEUU,
  ue: UE,
  china: CHINA,
  mexico: MEXICO,
  brasil: BRASIL,
}
