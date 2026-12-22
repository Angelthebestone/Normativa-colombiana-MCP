import type { FiltroIdentidad } from '../../nucleo/dominios/nit.ts'

type Opcional = 'nitEntidad' | 'referencia' | 'contratista' | 'nitContratista' | 'objeto' | 'tipo' | 'modalidad' | 'fechaFirma' | 'fechaInicio' | 'fechaFin' | 'valor' | 'estado' | 'ubicacion' | 'proceso' | 'enlace' | 'actualizado'

export type Contrato = { readonly id: string; readonly entidad: string } & { readonly [K in Opcional]?: string }

export type FiltroContratos = {
  readonly palabras?: string
  readonly entidad?: FiltroIdentidad
  readonly contratista?: FiltroIdentidad
  readonly desde?: string
  readonly hasta?: string
  readonly limite: number
  readonly pagina: number
}

export type PaginaContratos = { readonly contratos: ReadonlyArray<Contrato>; readonly hayMas: boolean; readonly repetidos: number }

export type Campo = readonly [etiqueta: string, valor: string]

/** El expediente original: sus campos ya rotulados y los documentos, o por qué no se pudieron leer. */
export type Expediente = {
  readonly campos: ReadonlyArray<Campo>
  readonly fichaOriginal: string
  readonly oportunidad?: string
  readonly ocid?: string
  // Por qué falta la parte que publica la API OCDS.
  readonly sinRelease?: string
  readonly documentos: { readonly lista: ReadonlyArray<{ readonly nombre: string; readonly ruta: string }> } | { readonly noLeidos: string }
}
