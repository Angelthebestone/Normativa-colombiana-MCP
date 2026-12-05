import type { Codigo } from '../../nucleo/norma/codigos.ts'
import type { ConsultaNorma } from '../../nucleo/norma/consulta.ts'
import type { Lote } from '../lote.ts'

export type Seccion = 'considerandos' | 'historial'

// Por dónde se llega a la norma: la ref que devolvió una lista o una identidad (tipo, número y año),
// que puede ser además un código conocido por su nombre o por su número.
export type Via =
  | { readonly clase: 'ref'; readonly ref: string }
  | { readonly clase: 'identidad'; readonly consulta: ConsultaNorma; readonly codigo?: Codigo }

export type PedidoLectura = {
  readonly via: Via
  readonly articulos: ReadonlyArray<string>
  readonly buscar?: string | undefined
  readonly seccion?: Seccion | undefined
  readonly historialDesde?: number | undefined
  readonly desde: number
  readonly limite: number
  readonly limiteCaracteres: number
  readonly avisos: ReadonlyArray<string>
}

export type PedidoLista = {
  readonly consulta: ConsultaNorma
  readonly limite: number
  readonly avisos: ReadonlyArray<string>
}

export type PedidoTema = {
  readonly tema: string
  readonly limite: number
  readonly tipo?: string | undefined
  readonly anio?: string | undefined
}

export type Pedido =
  | ({ readonly clase: 'lectura' } & PedidoLectura)
  | ({ readonly clase: 'lista' } & PedidoLista)
  | ({ readonly clase: 'tema' } & PedidoTema)

// Lo que pide la llamada: una norma, una lista o el lote que las pide todas de una vez.
export type Consulta = Pedido | Lote<Pedido>

export type Respuesta = { readonly clase: 'lectura' | 'lista'; readonly texto: string }
