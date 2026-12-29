import type { Portal } from '../../nucleo/dominios/portal.ts'
import { DIAN_COMERCIO } from './comercio/index.ts'
import { CONFECAMARAS } from './confecamaras/index.ts'
import { SUPERSOC_ESTADOS } from './estados/index.ts'
import { SIIS, SUPERSOC_INSOLVENCIA } from './siis/index.ts'
import { PORTALES_SIPI } from './sipi/index.ts'
import type { ExtraEmpresa, FiltroEmpresa } from './identidad.ts'

type PortalEmpresa = Portal<FiltroEmpresa, ExtraEmpresa>

/** Sin `fuente`, una búsqueda por nombre va solo a los registros que listan empresas. */
export const BUSQUEDA_EMPRESA: ReadonlyArray<PortalEmpresa> = [CONFECAMARAS, SIIS]

/** Las fuentes de una ficha sin `fuente`: todas se leen por el NIT sin dígito de verificación, para componer la misma empresa. */
export const FICHA_EMPRESA: ReadonlyArray<PortalEmpresa> = [...BUSQUEDA_EMPRESA, SUPERSOC_ESTADOS, SUPERSOC_INSOLVENCIA]

/** Las demás fuentes solo se consultan cuando se nombran en `fuente`. */
export const PORTALES_EMPRESA: ReadonlyArray<PortalEmpresa> = [...FICHA_EMPRESA, ...PORTALES_SIPI, DIAN_COMERCIO]
