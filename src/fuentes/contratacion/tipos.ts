/** Formas de un contrato publicado, de su filtro de búsqueda, de la página y del expediente ampliado de SECOP II. */
import type { FiltroIdentidad } from '../../nucleo/dominios/nit.ts'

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

export type Monto = {
  readonly valor: string
  readonly moneda?: string
}

export type DocumentoContrato = {
  readonly nombre: string
  /** Ruta oficial de descarga directa de SECOP II para este documento. */
  readonly ruta: string
}

export type DocumentosExpediente =
  | { readonly clase: 'leidos'; readonly lista: ReadonlyArray<DocumentoContrato> }
  /** Motivo por el que no se pudo leer la lista de documentos de la ficha original; nunca se calla como vacío. */
  | { readonly clase: 'no_leidos'; readonly motivo: string }

export type TransaccionContrato = {
  readonly fecha?: string
  readonly valor?: Monto
  readonly pagador?: string
}

export type ItemProceso = {
  readonly descripcion?: string
  readonly cantidad?: string
  readonly unidad?: string
  readonly valorUnitario?: Monto
}

/** Expediente ampliado de SECOP II original para la ficha con `detallado: true`. */
export type DetalleContrato = {
  readonly ocid?: string
  readonly planeacion?: {
    readonly justificacion?: string
    readonly presupuesto?: Monto
    readonly portafolio?: string
    readonly fuente?: string
    readonly meta?: string
    readonly asignado?: Monto
    readonly vigente?: Monto
  }
  readonly proceso?: {
    readonly estado?: string
    readonly estadoDetalle?: string
    readonly modalidad?: string
    readonly categoria?: string
    readonly justificacionModalidad?: string
    readonly valor?: Monto
    readonly presentacionDesde?: string
    readonly presentacionHasta?: string
    readonly contratoDesde?: string
    readonly contratoHasta?: string
    readonly oferentes?: string
    readonly descripcion?: string
    readonly items?: ReadonlyArray<ItemProceso>
  }
  readonly condiciones?: {
    readonly pagoAnticipado?: string
    readonly valorAnticipo?: Monto
    readonly obligacionesAmbientales?: string
    readonly obligacionesPoscontractuales?: string
    readonly otras?: string
  }
  readonly adjudicacion?: {
    readonly id?: string
    readonly fecha?: string
    readonly estado?: string
    readonly valor?: Monto
    readonly proveedores?: string
  }
  readonly contrato?: {
    readonly referencia?: string
    readonly estado?: string
    readonly fechaFirma?: string
    readonly inicio?: string
    readonly fin?: string
    readonly valor?: Monto
  }
  readonly ejecucion?: {
    readonly inicio?: string
    readonly fin?: string
    readonly medidas?: ReadonlyArray<readonly [string, Monto]>
    readonly transacciones?: ReadonlyArray<TransaccionContrato>
  }
  readonly entidad?: {
    readonly dependencia?: string
    readonly nivel?: string
    readonly orden?: string
    readonly sector?: string
    readonly rama?: string
  }
  readonly expediente?: string
  readonly fichaOriginal?: string
  readonly documentos: DocumentosExpediente
}
