import { sinTildes } from '../parse/texto.ts'

export type Codigo = {
  nombre: string
  tipo: string
  numero: string
  anio: string
  alias: string[]
  senado?: string
}

// "CP" y "C.C." quedan fuera por ambigüedad (Constitución Política; cédula).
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
  {
    nombre: 'Constitución Política de Colombia',
    tipo: 'constitucion',
    numero: '1',
    anio: '1991',
    alias: ['constitucion politica', 'constitucion politica de colombia', 'constitucion de 1991'],
    senado: 'constitucion_politica_1991',
  },
  {
    nombre: 'Reglamento del Congreso',
    tipo: 'ley',
    numero: '5',
    anio: '1992',
    alias: ['reglamento del congreso', 'estatuto del congreso'],
    senado: 'ley_0005_1992',
  },
  {
    nombre: 'Código Nacional de Seguridad y Convivencia Ciudadana',
    tipo: 'ley',
    numero: '1801',
    anio: '2016',
    alias: [
      'codigo nacional de seguridad y convivencia ciudadana',
      'codigo de policia',
      'codigo nacional de policia',
    ],
    senado: 'ley_1801_2016',
  },
]

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Más largo primero; sin \b final porque hay alias que acaban en punto.
const RE_ALIAS = new RegExp(
  `\\b(${CODIGOS.flatMap((c) => c.alias)
    .sort((a, b) => b.length - a.length)
    .map(escapar)
    .join('|')})(?![\\wáéíóúñ])`,
  'i',
)

const POR_ALIAS = new Map<string, Codigo>()
for (const c of CODIGOS) for (const a of c.alias) POR_ALIAS.set(a, c)

export function codigoCitado(texto: string): { codigo: Codigo; indice: number } | null {
  // `sinTildes` sustituye carácter a carácter: los índices son los del original.
  const m = sinTildes(texto).toLowerCase().match(RE_ALIAS)
  if (!m || m.index === undefined) return null
  const codigo = POR_ALIAS.get(m[1]!.toLowerCase())
  return codigo ? { codigo, indice: m.index } : null
}

export const referencia = (c: Codigo): string =>
  c.tipo === 'constitucion' ? c.nombre : `${c.tipo.charAt(0).toUpperCase()}${c.tipo.slice(1)} ${c.numero} de ${c.anio}`

// `norma` es el título del Gestor; `referencia` es como se busca (Estatuto Tributario = Decreto Ley).
export const equivalencia = (c: Codigo, norma: string): string =>
  c.tipo === 'constitucion'
    ? `«${c.nombre}» es la norma de normas y se cita por su nombre; el servidor la lee por artículo en la Secretaría del Senado.`
    : `«${c.nombre}» se cita aquí como ${norma}, que es su norma contenedora y lo que hay que escribir en un escrito.`

export const codigoDe = (tipo: string, numero: string, anio: string | undefined): Codigo | undefined =>
  CODIGOS.find(
    (c) => c.numero === numero && c.anio === anio && sinTildes(tipo).toLowerCase().includes(c.tipo),
  )

// Un código pedido por su nombre en `tipo` («código de comercio»): el alias entero, no un fragmento.
export const codigoPorNombre = (texto: string): Codigo | undefined =>
  POR_ALIAS.get(sinTildes(texto).toLowerCase().replace(/\s+/g, ' ').trim())
