/** Descriptor del dominio `diario`: la consulta de ediciones de la Imprenta Nacional. */
import { descriptorPublico, type DescriptorFuente } from '../../nucleo/dominios/tipos.ts'

export const DESCRIPTORES_DIARIO: ReadonlyArray<DescriptorFuente> = [
  descriptorPublico('diario', {
    clave: 'diario',
    nombre: 'Diario Oficial',
    portal: 'https://svrpubindc.imprenta.gov.co/diario/index.xhtml',
    cobertura: 'Ediciones del Diario Oficial por número, rango de fechas o tipo y número de norma.',
    limitaciones: 'Lista ediciones, no trae articulado ni un PDF con enlace estable; un vacío no prueba que la norma no exista.',
    capacidades: ['buscar'],
  }),
]
