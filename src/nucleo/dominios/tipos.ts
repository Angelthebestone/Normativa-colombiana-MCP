export const HERRAMIENTA_DE_DOMINIO = {
  norma: 'norma',
  jurisprudencia: 'jurisprudencia',
  diario: 'buscar_diario_oficial',
  contratacion: 'contratacion',
  empresa: 'empresa',
  persona: 'persona',
  datos: 'datos',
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
