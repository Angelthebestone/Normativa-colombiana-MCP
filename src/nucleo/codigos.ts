// El Gestor no publica el Código Civil: su texto sale de la Secretaría del Senado,
// y decir "no encontré la cita" ante "art. 946 del Código Civil" sonaría a que la
// norma no existe.
import { sinTildes } from './parse/texto.ts'

export type Codigo = {
  nombre: string
  tipo: string
  numero: string
  anio: string
  /** Se comparan sin tildes y en minúsculas. */
  alias: string[]
  /** Documento del Senado cuando el Gestor no lo publica: `codigo_civil`. */
  senado?: string
}

// "CP" y "C.C." quedan fuera: son a la vez otra cosa (Constitución Política; cédula).
export const CODIGOS: Codigo[] = [
  {
    nombre: 'Código Civil',
    tipo: 'ley',
    numero: '84',
    anio: '1873',
    alias: ['codigo civil', 'codigo civil colombiano', 'c. civil'],
    senado: 'codigo_civil',
  },
  {
    nombre: 'Código de Comercio',
    tipo: 'decreto',
    numero: '410',
    anio: '1971',
    alias: ['codigo de comercio', 'codigo del comercio', 'c. de co.'],
  },
  {
    nombre: 'Código Sustantivo del Trabajo',
    tipo: 'decreto',
    numero: '2663',
    anio: '1950',
    alias: ['codigo sustantivo del trabajo', 'codigo sustantivo de trabajo', 'cst'],
  },
  {
    nombre: 'Código Procesal del Trabajo y de la Seguridad Social',
    tipo: 'decreto',
    numero: '2158',
    anio: '1948',
    alias: [
      'codigo procesal del trabajo y de la seguridad social',
      'codigo procesal del trabajo',
      'codigo de procedimiento laboral',
      'cpts',
      'cpt',
    ],
  },
  {
    nombre: 'Código Penal',
    tipo: 'ley',
    numero: '599',
    anio: '2000',
    alias: ['codigo penal'],
  },
  {
    nombre: 'Código de Procedimiento Penal',
    tipo: 'ley',
    numero: '906',
    anio: '2004',
    alias: ['codigo de procedimiento penal', 'cpp'],
  },
  {
    nombre: 'Código General del Proceso',
    tipo: 'ley',
    numero: '1564',
    anio: '2012',
    alias: ['codigo general del proceso', 'cgp'],
  },
  {
    nombre: 'Código de Procedimiento Administrativo y de lo Contencioso Administrativo',
    tipo: 'ley',
    numero: '1437',
    anio: '2011',
    alias: ['codigo de procedimiento administrativo y de lo contencioso administrativo', 'cpaca'],
  },
  {
    nombre: 'Código de la Infancia y la Adolescencia',
    tipo: 'ley',
    numero: '1098',
    anio: '2006',
    alias: ['codigo de la infancia y la adolescencia', 'codigo de infancia y adolescencia'],
  },
  {
    nombre: 'Estatuto Tributario',
    tipo: 'decreto',
    numero: '624',
    anio: '1989',
    alias: ['estatuto tributario'],
  },
]

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Ordenados de más largo a más corto para que "código de procedimiento penal" gane
// a "código penal"; el cierre no es \b porque hay alias que acaban en punto.
const RE_ALIAS = new RegExp(
  `\\b(${CODIGOS.flatMap((c) => c.alias)
    .sort((a, b) => b.length - a.length)
    .map(escapar)
    .join('|')})(?![\\wáéíóúñ])`,
  'i',
)

const POR_ALIAS = new Map<string, Codigo>()
for (const c of CODIGOS) for (const a of c.alias) POR_ALIAS.set(a, c)

/** El índice sirve para comparar con el de una cita explícita: manda la primera. */
export function codigoCitado(texto: string): { codigo: Codigo; indice: number } | null {
  // `sinTildes` sustituye carácter a carácter: los índices son los del original.
  const m = sinTildes(texto).toLowerCase().match(RE_ALIAS)
  if (!m || m.index === undefined) return null
  const codigo = POR_ALIAS.get(m[1]!.toLowerCase())
  return codigo ? { codigo, indice: m.index } : null
}

export const referencia = (c: Codigo): string =>
  `${c.tipo.charAt(0).toUpperCase()}${c.tipo.slice(1)} ${c.numero} de ${c.anio}`

// `norma` es la forma oficial (el título del Gestor): `referencia` escribe el tipo
// con que se BUSCA, que no es el del Estatuto Tributario (Decreto Ley).
export const equivalencia = (c: Codigo, norma: string): string =>
  `«${c.nombre}» se cita aquí como ${norma}, que es su norma contenedora y lo que hay que escribir en un escrito.`

export const codigoDe = (tipo: string, numero: string, anio: string | undefined): Codigo | undefined =>
  CODIGOS.find(
    (c) => c.numero === numero && c.anio === anio && sinTildes(tipo).toLowerCase().includes(c.tipo),
  )
