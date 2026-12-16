/** La forma de un contrato publicado y el contrato que cumple cada fuente del dominio `contratacion`. */
import type { FiltroIdentidad } from '../../nucleo/dominios/nit.ts'
import type { DescriptorFuente } from '../../nucleo/dominios/tipos.ts'

/** Un campo ausente en la fuente es `undefined`: se omite al escribir, nunca se rellena. */
export type Contrato = {
  readonly id: string
  readonly entidad: string
  readonly nitEntidad?: string
  readonly referencia?: string
  readonly contratista?: string
  /** Solo si la fuente lo declara NIT: el número de una cédula no se muestra. */
  readonly nitContratista?: string
  readonly objeto?: string
  readonly tipo?: string
  readonly modalidad?: string
  readonly fechaFirma?: string
  readonly fechaInicio?: string
  readonly fechaFin?: string
  readonly valor?: string
  readonly estado?: string
  readonly ubicacion?: string
  readonly proceso?: string
  readonly enlace?: string
  readonly actualizado?: string
}

export type FiltroContratos = {
  readonly palabras?: string
  readonly entidad?: FiltroIdentidad
  readonly contratista?: FiltroIdentidad
  readonly desde?: string
  readonly hasta?: string
  readonly limite: number
  readonly pagina: number
}

export type PaginaContratos = {
  readonly contratos: ReadonlyArray<Contrato>
  readonly hayMas: boolean
  /** Filas repetidas por identificador que no se mostraron ni gastaron el límite. */
  readonly repetidos: number
}

export type FuenteContratos = {
  readonly descriptor: DescriptorFuente
  /** Enlace oficial del conjunto de datos, para cuando un contrato no trae el suyo. */
  readonly conjunto: string
  readonly ejemploId: string
  esId(id: string): boolean
  buscar(filtro: FiltroContratos): Promise<PaginaContratos>
  /** `undefined` si la fuente respondió sin ese contrato. */
  leer(id: string): Promise<Contrato | undefined>
}
