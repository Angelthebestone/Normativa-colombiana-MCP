import { LEXIS } from './enlace.ts'

export const INDICE = `${LEXIS}/elasticsearch/documents_pdn/_search`

export const COLECCIONES = {
  normas: 30,
  'corte-constitucional': 200,
  'consejo-estado': 100,
  'corte-suprema': 300,
} as const
export type Coleccion = keyof typeof COLECCIONES

export type DocIndice = {
  id?: number | string
  visualizacion?: number | string | null
  configid?: number | null
  name?: string | null
  titulo?: string | null
  tipo?: string | null
  subtipo?: string | null
  numero?: string | null
  anio?: string | null
  epigrafe?: string | null
  estado?: string | null
  entidad?: string | null
  sector?: string | null
  normademandada?: string | null
  magistradoponente?: string | null
  consejeroponente?: string | null
  magistradosuprema?: string | null
}


export type RespuestaFichas = {
  hits?: {
    total?: { value?: number } | number
    hits?: {
      sort?: number[]
      _source?: DocIndice
    }[]
  }
}
