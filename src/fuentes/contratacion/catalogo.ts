import type { DescriptorFuente } from '../../nucleo/dominios/tipos.ts'
import { SECOP } from './secop/index.ts'

export type { Contrato, Expediente, FiltroContratos } from './tipos.ts'
export { SECOP }

export const DESCRIPTORES_CONTRATACION: ReadonlyArray<DescriptorFuente> = [SECOP.descriptor]
