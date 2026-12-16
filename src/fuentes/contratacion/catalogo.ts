/**
 * Catálogo del dominio `contratacion`: la única puerta de la herramienta hacia el portal SECOP II.
 */
import type { DescriptorFuente } from '../../nucleo/dominios/tipos.ts'
import { SECOP } from './secop/index.ts'

export type {
  Contrato,
  FiltroContratos,
  PaginaContratos,
  DetalleContrato,
  Monto,
  DocumentoContrato,
  TransaccionContrato,
  ItemProceso,
} from './tipos.ts'
export { SECOP }

export const DESCRIPTORES_CONTRATACION: ReadonlyArray<DescriptorFuente> = [SECOP.descriptor]
