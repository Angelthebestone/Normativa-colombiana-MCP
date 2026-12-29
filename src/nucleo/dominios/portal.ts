export const HERRAMIENTA_DE_DOMINIO = {
  norma: 'norma',
  jurisprudencia: 'jurisprudencia',
  diario: 'buscar_diario_oficial',
  contratacion: 'contratacion',
  empresa: 'empresa',
  persona: 'persona',
  datos: 'datos',
  comercio: 'comercio_exterior',
} as const

export type Dominio = keyof typeof HERRAMIENTA_DE_DOMINIO

export const DOMINIOS = Object.keys(HERRAMIENTA_DE_DOMINIO) as ReadonlyArray<Dominio>

export type DescriptorFuente = {
  readonly clave: string
  readonly nombre: string
  readonly dominio: Dominio
  readonly portal: string
  readonly cobertura: string
  readonly limitaciones: string
  readonly capacidades: ReadonlyArray<'buscar' | 'leer' | 'ficha' | 'contratos'>
}

/** Un dato publicado; sin valor, la fuente no lo trae y la ficha lo dice. */
export type Dato = readonly [etiqueta: string, valor: string | undefined]

/** Un registro tal como lo publica un portal; `id` es lo que viaja en la ref. */
export type Registro = {
  readonly id: string
  readonly titulo: string
  readonly datos: ReadonlyArray<Dato>
  readonly enlace: string
  readonly notas?: ReadonlyArray<string>
  /** El registro está completo en el listado: no se da ref. */
  readonly sinFicha?: true
}

/** Qué filas de la lista completa del portal se quieren, sin importar de cuántas en cuántas pagine él. */
export type Tramo = { readonly desde: number; readonly cuantos: number }

export type Pagina = { readonly registros: ReadonlyArray<Registro>; readonly hayMas: boolean; readonly nota?: string }

/** Un portal de un dominio. `Filtro` es lo que sabe buscar el dominio y `Extra`, lo que admite su ficha además del id. */
export type Portal<Filtro, Extra = undefined> = {
  readonly descriptor: DescriptorFuente
  readonly ejemploId: string
  /** Cada registro de su lista cuesta una petición: entre varias fuentes se le piden solo los que se van a mostrar. */
  readonly unaPeticionPorFila?: true
  esId(id: string): boolean
  /** Por qué este portal no se consulta con este filtro. */
  noAplica?(filtro: Filtro): string | undefined
  buscar(filtro: Filtro, tramo: Tramo): Promise<Pagina>
  leer(id: string, extra: Extra): Promise<Registro | undefined>
}

/** La página que empieza en la primera fila dada; hay más si llegaron más de `cuantos` (por eso se pide una de más). */
export const paginaDe = <F>(filas: ReadonlyArray<F>, cuantos: number, registroDe: (fila: F) => Registro, nota?: string): Pagina => ({
  registros: filas.slice(0, cuantos).map((f) => registroDe(f)),
  hayMas: filas.length > cuantos,
  nota,
})
