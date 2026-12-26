import type { DescriptorFuente } from '../../nucleo/dominios/tipos.ts'
import { MULTAS } from './multas/index.ts'
import { PAA, PAA_I } from './paa/index.ts'
import { PROPONENTES, PROPONENTES_I } from './proponentes/index.ts'
import type { PortalContratacion } from './registros.ts'
import { SECOP } from './secop/index.ts'
import { SECOP_I } from './secop_i/index.ts'
import type { FuenteContratos } from './tipos.ts'

export { valorLegible } from './valores.ts'
export type { PortalContratacion } from './registros.ts'
export type { Contrato, Expediente, FiltroContratos, FuenteContratos, Relacionados } from './tipos.ts'

/** La primera es la que se consulta si no se pide otra. */
export const FUENTES_CONTRATACION = [SECOP, SECOP_I] as const satisfies ReadonlyArray<FuenteContratos>

/** Lo que se busca suelto con `fuente`, sin ser un contrato. */
export const BUSQUEDAS_SUELTAS: ReadonlyMap<string, ReadonlyArray<PortalContratacion>> = new Map([
  ['multas', [MULTAS]],
  ['proponentes', [PROPONENTES, PROPONENTES_I]],
  ['paa', [PAA, PAA_I]],
])

/** Las búsquedas sueltas cuyos registros se leen aparte con su ref. */
export const PORTALES_CON_FICHA: ReadonlyArray<PortalContratacion> = [PAA, PAA_I]

export const DESCRIPTORES_CONTRATACION: ReadonlyArray<DescriptorFuente> = [...FUENTES_CONTRATACION, ...[...BUSQUEDAS_SUELTAS.values()].flat()].map((f) => f.descriptor)
