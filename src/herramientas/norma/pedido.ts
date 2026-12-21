import type { Codigo } from '../../nucleo/norma/codigos.ts'
import type { ConsultaNorma } from '../../nucleo/norma/consulta.ts'
import type { SeccionAnla } from '../../fuentes/normas/actos.ts'
import type { Notas } from '../../nucleo/respuesta/compacta.ts'
import type { PedidoParagrafos } from '../../nucleo/norma/paragrafos.ts'
import type { BloqueImagen } from '../../nucleo/respuesta/contenido.ts'
import type { Lote } from '../lote.ts'

export type Seccion = 'considerandos' | 'historial' | 'jurisprudencia'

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
  readonly notas: Notas
  readonly cabecera: boolean
  readonly exacto: boolean
  readonly paragrafos: PedidoParagrafos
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

export type PedidoAnla = {
  readonly tema: string
  readonly clave: SeccionAnla
  readonly tipo?: string | undefined
  readonly anio?: string | undefined
  readonly desde: number
}

export type PedidoComparacion = { readonly a: PedidoLectura; readonly b: PedidoLectura }

export type Pedido =
  | ({ readonly clase: 'lectura' } & PedidoLectura)
  | ({ readonly clase: 'lista' } & PedidoLista)
  | ({ readonly clase: 'tema' } & PedidoTema)
  | ({ readonly clase: 'anla' } & PedidoAnla)
  | ({ readonly clase: 'comparacion' } & PedidoComparacion)

export type Consulta = Pedido | Lote<Pedido>

export type Respuesta = {
  readonly clase: 'lectura' | 'lista' | 'comparacion'
  readonly texto: string
  readonly imagenes?: ReadonlyArray<BloqueImagen>
}
