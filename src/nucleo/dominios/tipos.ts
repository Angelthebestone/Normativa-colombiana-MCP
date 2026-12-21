export const DOMINIOS = ['norma', 'jurisprudencia', 'diario', 'contratacion'] as const

export type Dominio = (typeof DOMINIOS)[number]

type Acceso = 'publico'

type Capacidad = 'buscar' | 'leer' | 'ficha' | 'contratos'

export type DescriptorFuente = {
  readonly clave: string
  readonly nombre: string
  readonly dominio: Dominio
  readonly acceso: Acceso
  readonly portal: string
  readonly cobertura: string
  readonly limitaciones: string
  readonly capacidades: ReadonlyArray<Capacidad>
}

export const descriptorPublico = (dominio: Dominio, d: Omit<DescriptorFuente, 'dominio' | 'acceso'>): DescriptorFuente => ({
  ...d,
  dominio,
  acceso: 'publico',
})

export const HERRAMIENTA_DE_DOMINIO: Readonly<Record<Dominio, string>> = {
  norma: 'norma',
  jurisprudencia: 'jurisprudencia',
  diario: 'buscar_diario_oficial',
  contratacion: 'contratacion',
}
