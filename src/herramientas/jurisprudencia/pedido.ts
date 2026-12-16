import type { Notas } from '../../nucleo/respuesta/compacta.ts'
import type { Sala } from '../../fuentes/jurisprudencia/suprema/index.ts'
import type { FiltrosSic } from '../../fuentes/jurisprudencia/sic/index.ts'
import type { TipoProvidencia as TipoCorte } from '../../fuentes/jurisprudencia/corte/index.ts'
import type { ClaveTramo } from '../../nucleo/parse/secciones.ts'
import type { Lote } from '../lote.ts'

export const CORTES = ['constitucional', 'suprema', 'consejo_estado', 'sic'] as const

export type Corte = (typeof CORTES)[number]

// Las claves de FUENTES que hay detrás de cada corte; el Gestor no interviene en esta herramienta.
export const FUENTE = {
  constitucional: 'corte',
  suprema: 'suprema',
  consejo_estado: 'consejo',
  sic: 'sic_relatoria',
} as const satisfies Record<Corte, string>

export type SeccionLectura = ClaveTramo

type IdentidadConstitucional = {
  readonly tipo: TipoCorte
  readonly numero: string
  readonly anio: string
}

// La identidad de la Constitucional se guarda para reanudar la lectura con los mismos tres campos; con ruta, con la ruta.
export type ViaLectura =
  | {
      readonly corte: 'constitucional'
      readonly ruta: string
      readonly rotulo: string
      readonly identidad?: IdentidadConstitucional | undefined
    }
  | { readonly corte: 'suprema'; readonly ruta: string; readonly sala: Sala }
  | { readonly corte: 'consejo_estado'; readonly id: string }
  | { readonly corte: 'sic'; readonly id: string }

export type ParamsLectura = {
  readonly seccion?: SeccionLectura | undefined
  readonly buscar?: string | undefined
  readonly desde: number
  readonly limiteCaracteres: number
  readonly notas: Notas
  /** Con `false` (defecto) el texto va primero y la procedencia en una línea final. */
  readonly cabecera: boolean
  /** Con `buscar`: frase literal en vez de palabras significativas sueltas. */
  readonly exacto: boolean
  readonly avisos: ReadonlyArray<string>
}

export type ListaConstitucional = {
  readonly corte: 'constitucional'
  readonly palabras: string
  readonly tipos: ReadonlyArray<TipoCorte>
  readonly desde?: string | undefined
  readonly hasta?: string | undefined
  readonly pagina: number
  readonly limite: number
  readonly avisos: ReadonlyArray<string>
}

export type ListaSuprema = {
  readonly corte: 'suprema'
  readonly palabras: string
  readonly sala: Sala
  readonly anio?: string | undefined
  readonly magistrado?: string | undefined
  readonly exacto: boolean
  readonly pagina: number
  readonly limite: number
  readonly avisos: ReadonlyArray<string>
}

export type ListaConsejo = {
  readonly corte: 'consejo_estado'
  readonly texto?: string | undefined
  readonly radicado?: string | undefined
  readonly exacto: boolean
  readonly pagina: number
  readonly limite: number
  readonly avisos: ReadonlyArray<string>
}

export type ListaSic = {
  readonly corte: 'sic'
  readonly filtros: FiltrosSic
  readonly porExpediente: boolean
  readonly seccion?: SeccionLectura | undefined
  readonly buscar?: string | undefined
  readonly limiteCaracteres: number
  readonly avisos: ReadonlyArray<string>
}

export type PedidoLista = ListaConstitucional | ListaSuprema | ListaConsejo | ListaSic

export type Pedido =
  | ({ readonly clase: 'lista' } & PedidoLista)
  | { readonly clase: 'lectura'; readonly via: ViaLectura; readonly params: ParamsLectura }
  | { readonly clase: 'citada_por'; readonly sentencia: string; readonly limite: number }

// Lo que pide la llamada: una providencia, una lista o el lote que las pide todas de una vez.
export type Consulta = Pedido | Lote<Pedido>

export type Respuesta = { readonly clase: 'lista' | 'lectura' | 'citada_por'; readonly texto: string }
