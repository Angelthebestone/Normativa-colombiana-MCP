/** Descriptores del dominio `norma` y la matriz de 85 áreas que acompaña a `catalogo://fuentes`. */
import type { DescriptorFuente } from '../../nucleo/dominios/tipos.ts'
import { COBERTURA } from '../../nucleo/norma/cobertura.ts'
import { adaptadores, type Adaptador } from '../sectorial/adaptador.ts'
import { POR_INSTITUCION } from './registro.ts'

const norma = (d: Omit<DescriptorFuente, 'dominio' | 'acceso'>): DescriptorFuente => ({
  ...d,
  dominio: 'norma',
  acceso: 'publico',
})

// Fuentes con lector propio y sin adaptador sectorial: su descripción no sale de otro sitio.
const PROPIAS: ReadonlyArray<DescriptorFuente> = [
  norma({
    clave: 'gestor',
    nombre: 'Gestor Normativo de Función Pública',
    portal: 'https://www.funcionpublica.gov.co/eva/gestornormativo/',
    cobertura: 'Corpus principal: Constitución, leyes, decretos, códigos y actos nacionales con texto articulado, notas de vigencia y temas oficiales.',
    limitaciones: 'No cubre todos los actos de reguladores ni de entes territoriales; sus notas son del editor del portal.',
    capacidades: ['buscar', 'leer'],
  }),
  norma({
    clave: 'suin',
    nombre: 'SUIN-Juriscol',
    portal: 'https://www.suin-juriscol.gov.co/',
    cobertura: 'Ficha de vigencia y texto de normas nacionales; providencias asociadas a cada norma.',
    limitaciones: 'El portal responde lento o se cae a ratos; su estado de vigencia se cita tal cual, nunca se deduce.',
    capacidades: ['buscar', 'leer', 'ficha'],
  }),
  norma({
    clave: 'senado',
    nombre: 'Secretaría del Senado',
    portal: 'http://www.secretariasenado.gov.co/',
    cobertura: 'Leyes, códigos y colecciones parlamentarias con notas de vigencia de la Secretaría del Senado.',
    limitaciones: 'Solo sirve HTTP plano; las notas son del editor del Senado y no sustituyen el Diario Oficial.',
    capacidades: ['buscar', 'leer'],
  }),
  norma({
    clave: 'dian',
    nombre: 'Normograma de la DIAN',
    portal: 'https://normograma.dian.gov.co/',
    cobertura: 'Normativa tributaria, aduanera y cambiaria, conceptos y circulares de la DIAN; respaldo de normas que el Gestor no tiene.',
    limitaciones: 'Sus notas de vigencia y concordancias son del editor del normograma; se trasladan sin afirmar vigencia.',
    capacidades: ['buscar', 'leer'],
  }),
  norma({
    clave: 'creg',
    nombre: 'Normograma de la CREG',
    portal: 'https://gestornormativo.creg.gov.co/',
    cobertura: 'Resoluciones, circulares y conceptos de la Comisión de Regulación de Energía y Gas.',
    limitaciones: 'Sus notas de vigencia son del editor del normograma; los anexos en PDF aparte no siempre se leen.',
    capacidades: ['buscar', 'leer'],
  }),
  norma({
    clave: 'upme',
    nombre: 'UPME',
    portal: 'https://www.upme.gov.co/nosotros/biblioteca-juridica/biblioteca-juridica/',
    cobertura: 'Resoluciones y circulares de la Unidad de Planeación Minero Energética.',
    limitaciones: 'Listado del portal sin estado de vigencia; el texto sale del PDF publicado.',
    capacidades: ['buscar', 'leer'],
  }),
  norma({
    clave: 'anh',
    nombre: 'ANH',
    portal: 'https://www.anh.gov.co/',
    cobertura: 'Acuerdos, resoluciones y circulares de la Agencia Nacional de Hidrocarburos.',
    limitaciones: 'Listado del portal sin estado de vigencia; el texto sale del PDF publicado.',
    capacidades: ['buscar', 'leer'],
  }),
  norma({
    clave: 'anla',
    nombre: 'ANLA (Eureka)',
    portal: 'https://www.anla.gov.co/eureka/',
    cobertura: 'Normativa ambiental y de licenciamiento organizada por secciones temáticas de Eureka.',
    limitaciones: 'Eureka agrupa por tema y no publica estado de vigencia; los temas se listan, no se leen enteros.',
    capacidades: ['buscar', 'leer'],
  }),
]

function deAdaptador(a: Adaptador): DescriptorFuente {
  return norma({
    clave: a.id,
    nombre: a.nombre,
    portal: a.portal,
    cobertura: a.cobertura ?? `${a.sector}; tipos: ${a.tiposDocumento.join(', ')}.`,
    limitaciones: a.limitaciones ?? a.advertencia,
    capacidades: POR_INSTITUCION.get(a.id)?.leer ? ['buscar', 'leer'] : ['buscar'],
  })
}

/** Una entrada por clave: las propias primero y luego cada institución con adaptador, sin repetir. */
export function descriptoresDeNorma(): ReadonlyArray<DescriptorFuente> {
  const propias = new Set(PROPIAS.map((d) => d.clave))
  const instituciones = adaptadores().filter((a) => POR_INSTITUCION.has(a.id) && !propias.has(a.id))
  return [...PROPIAS, ...instituciones.map(deAdaptador)]
}

/** Las claves que `norma` sabe activar: las de FUENTES y las de `institucion`. */
export const clavesDeInstitucion = (): ReadonlyArray<string> => [...POR_INSTITUCION.keys()]

/** La matriz de áreas no es una fuente: acompaña al catálogo para decir qué fuente cubre cada área. */
export function anexoDeCobertura(): string {
  const cubiertas: string[] = []
  const sinFuente: string[] = []
  for (const entrada of COBERTURA) {
    if (entrada.estado === 'sin-fuente-publica') sinFuente.push(`- ${entrada.area}: sin-fuente-publica — ${entrada.motivo}`)
    else cubiertas.push(`- ${entrada.area}: ${entrada.fuentes.join(', ')} (tipos: ${entrada.tiposDocumento.join(', ')})`)
  }
  return [
    `## Cobertura por área jurídica (${COBERTURA.length} áreas)`,
    ...cubiertas,
    '',
    '## Áreas sin fuente pública dedicada',
    ...(sinFuente.length
      ? sinFuente
      : [`Ninguna: las ${COBERTURA.length} áreas tienen al menos una fuente pública asignada en el catálogo.`]),
  ].join('\n')
}
