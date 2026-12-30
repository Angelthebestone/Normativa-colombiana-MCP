import type { Dato, DescriptorFuente } from '../../nucleo/dominios/portal.ts'

export const MERCADOS = ['eeuu', 'ue', 'china', 'mexico', 'brasil'] as const
export type Mercado = (typeof MERCADOS)[number]

export const BLOQUES = ['arancel', 'impuestos', 'requisitos', 'sanciones'] as const
export type Bloque = (typeof BLOQUES)[number]

export const NOMBRE_DE_MERCADO: Readonly<Record<Mercado, string>> = { eeuu: 'Estados Unidos', ue: 'Unión Europea', china: 'China', mexico: 'México', brasil: 'Brasil' }

/** Cuánto del bloque se puede consultar; un hueco siempre lleva motivo y enlace oficial. */
export type Estado =
  | { readonly tipo: 'cubierto' }
  | { readonly tipo: 'parcial'; readonly motivo: string; readonly enlace: string }
  | { readonly tipo: 'no_cubierto'; readonly motivo: string; readonly enlace: string }

/** Una línea arancelaria, un impuesto, un requisito o un tramo de texto, tal como lo publica la fuente. */
export type Linea = { readonly titulo: string; readonly datos: ReadonlyArray<Dato>; readonly enlace: string }

export type Pedido = {
  readonly codigo: string
  /** Estado miembro de destino; solo lo usa la UE. */
  readonly destino?: string
  readonly desde: number
  readonly cuantos: number
}

export type Hallado = {
  readonly tipo: 'hallado'
  readonly estado: Estado
  readonly lineas: ReadonlyArray<Linea>
  /** Cuántas hay en total, para decir cuántas faltan. */
  readonly total: number
  readonly notas: ReadonlyArray<string>
  /** Se escribe con el encabezado común una vez y una línea por código. */
  readonly compacta?: true
}

/** El código no está en la nomenclatura del mercado: no es arancel cero ni ausencia de medidas. */
export type Inexistente = { readonly tipo: 'codigo_inexistente'; readonly detalle: string; readonly enlace: string }

export type Respuesta = Hallado | Inexistente

export type PortalMercado = {
  readonly descriptor: DescriptorFuente
  readonly mercado: Mercado
  /** El idioma de las descripciones y textos de la fuente. */
  readonly idioma: string
  /** Líneas por página de los bloques que no usan las de siempre. */
  readonly porPagina?: Readonly<Partial<Record<Bloque, number>>>
  readonly arancel: (p: Pedido) => Promise<Respuesta>
  readonly impuestos: (p: Pedido) => Promise<Respuesta>
  readonly requisitos: (p: Pedido) => Promise<Respuesta>
  readonly sanciones: (p: Omit<Pedido, 'codigo' | 'destino'>) => Promise<Respuesta>
}

export const noCubierto = (motivo: string, enlace: string): Hallado => ({ tipo: 'hallado', estado: { tipo: 'no_cubierto', motivo, enlace }, lineas: [], total: 0, notas: [] })

/** El tramo pedido de la lista completa. */
export const hallado = (estado: Estado, todas: ReadonlyArray<Linea>, p: Pick<Pedido, 'desde' | 'cuantos'>, notas: ReadonlyArray<string> = []): Hallado => ({
  tipo: 'hallado',
  estado,
  lineas: todas.slice(p.desde, p.desde + p.cuantos),
  total: todas.length,
  notas,
})
