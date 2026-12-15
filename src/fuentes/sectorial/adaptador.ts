export type ActoSectorial = {
  tipo: string
  numero: string
  anio: string
  fecha: string
  epigrafe: string
  url: string
}

export type ResultadoSectorial = {
  items: ActoSectorial[]
  total?: number | undefined
  nota?: string | undefined
  url: string
}

export type OpcionesSectorial = {
  texto?: string | undefined
  anio?: string | undefined
  tipo?: string | undefined
  categoria?: string | undefined
  pagina?: number | undefined
  limite?: number | undefined
  solo_entidad?: boolean | undefined
}

export type ModoLectura =
  | { readonly modo: 'enlace' }
  | { readonly modo: 'bloqueada'; readonly razon: string; readonly sugerencia: string }

export type AccesoFuente = 'publico' | 'credenciales' | 'local'

export type Adaptador = {
  id: string
  nombre: string
  sector: string
  portal: string
  acceso: AccesoFuente
  dominioPermitido: string
  dominiosDocumento: readonly string[]
  lectura: ModoLectura
  tiposDocumento: string[]
  advertencia: string
  cobertura?: string
  limitaciones?: string
  areas?: readonly string[]
  canario?: string
  buscar(opts: OpcionesSectorial): Promise<ResultadoSectorial>
}

export type Metadatos = Omit<Adaptador, 'acceso' | 'dominioPermitido' | 'dominiosDocumento' | 'lectura' | 'buscar'> & {
  readonly acceso?: AccesoFuente
  readonly dominiosDocumento?: readonly string[]
  readonly lectura?: ModoLectura
}

export const regulador = (f: Metadatos & { readonly buscar: Adaptador['buscar'] }): Adaptador => {
  const origen = origenDe(f.id, f.portal)
  return {
    ...f,
    acceso: f.acceso ?? 'publico',
    dominioPermitido: origen,
    dominiosDocumento: f.dominiosDocumento?.length ? f.dominiosDocumento : [origen],
    lectura: f.lectura ?? { modo: 'enlace' },
  }
}

function origenDe(id: string, portal: string): string {
  const u = URL.parse(portal)
  if (u?.protocol !== 'https:') throw new Error(`El adaptador "${id}" declara un portal que no es una URL https: "${portal}".`)
  return u.origin
}

const REGISTRO = new Map<string, Adaptador>()

function validar(a: Adaptador): void {
  if (a.acceso !== 'publico') {
    throw new Error(`La fuente "${a.id}" declara acceso "${a.acceso}": solo se aceptan fuentes con acceso "publico".`)
  }
  if (!a.tiposDocumento.length) {
    throw new Error(`El adaptador "${a.id}" no declara ningún tipoDocumento.`)
  }
  if (!(a.limitaciones ?? a.advertencia).trim()) {
    throw new Error(`El adaptador "${a.id}" no declara sus limitaciones (advertencia): un vacío se leería como inexistencia.`)
  }
  if (a.cobertura !== undefined && !a.cobertura.trim()) {
    throw new Error(`El adaptador "${a.id}" declara cobertura vacía.`)
  }
  if (a.areas !== undefined && !a.areas.length) {
    throw new Error(`El adaptador "${a.id}" declara lista de áreas vacía.`)
  }
  if (a.canario !== undefined && !a.canario.trim()) {
    throw new Error(`El adaptador "${a.id}" declara canario vacío.`)
  }
}

export function registrar(...adaptadores: Adaptador[]): void {
  for (const a of adaptadores) {
    validar(a) // antes de insertar: un alta fallida no contamina el mapa
    REGISTRO.set(a.id, a)
  }
}

export const adaptadores = (): Adaptador[] => [...REGISTRO.values()]

export const adaptador = (id: string): Adaptador | undefined => REGISTRO.get(id)

export type Origen = Pick<Adaptador, 'nombre' | 'dominioPermitido'>

// Sin ella, `url` a 127.0.0.1 salía desde el proceso (SSRF).
export function exigirOrigen(a: Origen, url: string): URL {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new Error(`Enlace inválido: ${url}.`)
  }
  if (u.protocol !== 'https:' || u.origin !== new URL(a.dominioPermitido).origin) {
    throw new Error(`El enlace ${url} no pertenece al dominio permitido de ${a.nombre} (${a.dominioPermitido}).`)
  }
  if (u.username || u.password) {
    throw new Error(`El enlace ${url} lleva credenciales: los actos de ${a.nombre} se leen sin ellas.`)
  }
  return u
}
