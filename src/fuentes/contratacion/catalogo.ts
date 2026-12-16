/** Catálogo del dominio `contratacion`: la única puerta de la herramienta hacia sus fuentes. */
import type { DescriptorFuente } from '../../nucleo/dominios/tipos.ts'
import { SECOP } from './secop/index.ts'
import type { FuenteContratos } from './tipos.ts'

export type { Contrato, FiltroContratos, FuenteContratos, PaginaContratos } from './tipos.ts'

/** Una fuente nueva entra aquí con su adaptador; el esquema de la herramienta no cambia. */
export const FUENTES_CONTRATACION: ReadonlyMap<string, FuenteContratos> = new Map([[SECOP.descriptor.clave, SECOP]])

export const DESCRIPTORES_CONTRATACION: ReadonlyArray<DescriptorFuente> = [...FUENTES_CONTRATACION.values()].map(
  (f) => f.descriptor,
)
