/** La forma de un dominio y de las fuentes que lo alimentan; datos puros, sin E/S ni fuentes concretas. */

/** Los dominios previstos; solo los de `DOMINIOS_REGISTRADOS` tienen herramienta. */
export type Dominio = 'norma' | 'jurisprudencia' | 'diario' | 'contratacion'

/** Solo `publico` entra al catálogo: credenciales, captcha o ficheros locales no son fuentes de este servidor. */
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

/** Fija `dominio` y `acceso`: ninguna fuente del catálogo los escribe a mano, así ninguna entra sin ser pública. */
export const descriptorPublico = (dominio: Dominio, d: Omit<DescriptorFuente, 'dominio' | 'acceso'>): DescriptorFuente => ({
  ...d,
  dominio,
  acceso: 'publico',
})

export const DOMINIOS_REGISTRADOS = ['norma', 'jurisprudencia', 'diario', 'contratacion'] as const

export type DominioRegistrado = (typeof DOMINIOS_REGISTRADOS)[number]

/** La herramienta pública de cada dominio registrado: una por dominio, nunca una por fuente. */
export const HERRAMIENTA_DE_DOMINIO: Readonly<Record<DominioRegistrado, string>> = {
  norma: 'norma',
  jurisprudencia: 'jurisprudencia',
  diario: 'buscar_diario_oficial',
  contratacion: 'contratacion',
}
