import { sinTildes } from '../parse/texto.ts'

export type Codigo = { readonly nombre: string; readonly tipo: string; readonly numero: string; readonly anio: string; readonly alias: ReadonlyArray<string>; readonly senado?: string }

const codigo = (nombre: string, norma: string, alias: ReadonlyArray<string>, senado?: string): Codigo => {
  const [tipo = '', numero = '', anio = ''] = norma.split(' ')
  return { nombre, tipo, numero, anio, alias: [sinTildes(nombre).toLowerCase(), ...alias], senado }
}

/** Los códigos con nombre propio, la norma que los contiene, sus alias y su archivo en la Secretaría del Senado. */
export const CODIGOS: ReadonlyArray<Codigo> = [
  codigo('Código Civil', 'ley 84 1873', ['codigo civil colombiano', 'c. civil'], 'codigo_civil'),
  codigo('Código de Comercio', 'decreto 410 1971', ['codigo del comercio', 'c. de co.']),
  codigo('Código Sustantivo del Trabajo', 'decreto 2663 1950', ['codigo sustantivo de trabajo', 'cst']),
  codigo('Código Procesal del Trabajo y de la Seguridad Social', 'decreto 2158 1948', ['codigo procesal del trabajo', 'codigo de procedimiento laboral', 'cpts', 'cpt']),
  codigo('Código Penal', 'ley 599 2000', []),
  codigo('Código de Procedimiento Penal', 'ley 906 2004', ['cpp']),
  codigo('Código General del Proceso', 'ley 1564 2012', ['cgp']),
  codigo('Código de Procedimiento Administrativo y de lo Contencioso Administrativo', 'ley 1437 2011', ['cpaca']),
  codigo('Código de la Infancia y la Adolescencia', 'ley 1098 2006', ['codigo de infancia y adolescencia']),
  codigo('Estatuto Tributario', 'decreto 624 1989', []),
  codigo('Constitución Política de Colombia', 'constitucion 1 1991', ['constitucion politica', 'constitucion de 1991'], 'constitucion_politica_1991'),
  codigo('Reglamento del Congreso', 'ley 5 1992', ['estatuto del congreso'], 'ley_0005_1992'),
  codigo('Código Nacional de Seguridad y Convivencia Ciudadana', 'ley 1801 2016', ['codigo de policia', 'codigo nacional de policia'], 'ley_1801_2016'),
]

const POR_ALIAS = new Map(CODIGOS.flatMap((c) => c.alias.map((a) => [a, c] as const)))

const RE_ALIAS = new RegExp(`\\b(${[...POR_ALIAS.keys()].sort((a, b) => b.length - a.length).join('|').replaceAll('.', '\\.')})(?![\\wáéíóúñ])`)

export function codigoCitado(texto: string): { readonly codigo: Codigo; readonly indice: number } | null {
  const m = RE_ALIAS.exec(sinTildes(texto).toLowerCase())
  return m && { codigo: POR_ALIAS.get(m[1]!)!, indice: m.index }
}

export const referencia = (c: Codigo): string =>
  c.tipo === 'constitucion' ? c.nombre : `${c.tipo.charAt(0).toUpperCase()}${c.tipo.slice(1)} ${c.numero} de ${c.anio}`

export const equivalencia = (c: Codigo, norma: string): string =>
  c.tipo === 'constitucion' && !c.senado
    ? ''
    : c.tipo === 'constitucion'
    ? `«${c.nombre}» es la norma de normas y se cita por su nombre; el servidor la lee por artículo en la Secretaría del Senado.`
    : `«${c.nombre}» se cita aquí como ${norma}, que es su norma contenedora y lo que hay que escribir en un escrito.`

export const codigoDe = (tipo: string, numero: string, anio: string | undefined): Codigo | undefined =>
  CODIGOS.find((c) => c.numero === numero && c.anio === anio && sinTildes(tipo).toLowerCase().includes(c.tipo))

const CONSTITUCION = /^constitucion(?: politica)?(?: de colombia)?(?: (?:de )?(\d{4}))?$/

/** El código que nombra el texto; una constitución sin año es la de 1991. */
export function codigoPorNombre(texto: string, anio?: string): Codigo | undefined {
  const nombre = sinTildes(texto).toLowerCase().replace(/\s+/g, ' ').trim()
  const constitucion = CONSTITUCION.exec(nombre)
  const cual = constitucion?.[1] ?? anio ?? '1991'
  if (constitucion && cual !== '1991') return codigo(`Constitución Política de ${cual}`, `constitucion 1 ${cual}`, [])
  return POR_ALIAS.get(constitucion ? 'constitucion politica' : nombre)
}
