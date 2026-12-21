import type { ConsultaNorma } from '../../nucleo/norma/consulta.ts'
import type { Codigo } from '../../nucleo/norma/codigos.ts'
import type { PedidoParagrafos } from '../../nucleo/norma/paragrafos.ts'
import type { Notas } from '../../nucleo/respuesta/compacta.ts'
import type { Contenido } from '../../nucleo/respuesta/contenido.ts'

/** Un pedido ya validado: qué modo anuncia y cómo se escribe. */
export type Pedido = { readonly clase: 'lectura' | 'lista' | 'comparacion'; readonly cabecera?: boolean; readonly escribir: () => Promise<Contenido> }

export type Via = { readonly ref: string } | { readonly consulta: ConsultaNorma; readonly codigo?: Codigo }

export type PedidoLectura = {
  readonly via: Via
  readonly articulos: ReadonlyArray<string>
  readonly buscar?: string
  readonly seccion?: 'considerandos' | 'historial' | 'jurisprudencia'
  readonly historialDesde?: number
  readonly desde: number
  readonly candidatas: number
  readonly limite: number
  readonly notas: Notas
  readonly cabecera: boolean
  readonly exacto: boolean
  readonly paragrafos: PedidoParagrafos
  readonly avisos: ReadonlyArray<string>
}

export const recortado = (texto: string, maximo: number): string => (texto.length > maximo ? `${texto.slice(0, maximo)}…` : texto)

/** Las líneas con algo, unidas. */
export const enLineas = (...lineas: ReadonlyArray<string | false | undefined>): string => lineas.filter(Boolean).join('\n')
