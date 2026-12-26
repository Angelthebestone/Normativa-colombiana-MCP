import type { FiltroIdentidad } from '../../nucleo/dominios/nit.ts'
import type { DescriptorFuente } from '../../nucleo/dominios/tipos.ts'

type Opcional = 'nitEntidad' | 'referencia' | 'contratista' | 'nitContratista' | 'objeto' | 'tipo' | 'modalidad' | 'fechaFirma' | 'fechaInicio' | 'fechaFin' | 'valor' | 'estado' | 'ubicacion' | 'proceso' | 'enlace' | 'actualizado'

/** `otros` resume las demás filas del mismo proceso, donde un número reúne varios contratos. */
export type Contrato = { readonly id: string; readonly entidad: string; readonly otros?: string } & { readonly [K in Opcional]?: string }

export type FiltroContratos = {
  readonly palabras?: string
  readonly entidad?: FiltroIdentidad
  readonly contratista?: FiltroIdentidad
  readonly desde?: string
  readonly hasta?: string
  readonly valorMin?: number
  readonly valorMax?: number
  readonly modalidad?: string
  readonly tipo?: string
  readonly estado?: string
  readonly departamento?: string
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
  /** `plantilla` es la ruta de descarga, con <id> donde va el de cada documento. */
  readonly documentos: { readonly plantilla: string; readonly lista: ReadonlyArray<{ readonly nombre: string; readonly id: string }> } | { readonly noLeidos: string }
}

/** Lo que otros conjuntos publican de un contrato: sus campos y las secciones que no se pudieron leer. */
export type Relacionados = { readonly campos: ReadonlyArray<Campo>; readonly avisos: ReadonlyArray<string> }

/** Una plataforma de contratos; solo SECOP II trae expediente original. */
export type FuenteContratos = {
  readonly descriptor: DescriptorFuente
  /** La página pública del conjunto de datos. */
  readonly conjunto: string
  readonly ejemploId: string
  readonly advertencia: string
  readonly sobreVacio: string
  esId(id: string): boolean
  buscar(filtro: FiltroContratos): Promise<PaginaContratos>
  leer(id: string): Promise<Contrato | undefined>
  expediente?(contrato: Contrato): Promise<Expediente>
  relacionados(contrato: Contrato): Promise<Relacionados>
}
