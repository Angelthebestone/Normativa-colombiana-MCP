import type { DescriptorFuente } from '../../nucleo/dominios/portal.ts'
import { COBERTURA } from '../../nucleo/norma/cobertura.ts'
import type { Adaptador } from '../sectorial/adaptador.ts'
import { ADAPTADORES } from '../sectorial/registro.ts'

type Propia = Omit<DescriptorFuente, 'dominio' | 'capacidades'> & Partial<Pick<DescriptorFuente, 'capacidades'>>

const PROPIAS = ([
  {
    clave: 'gestor',
    nombre: 'Gestor Normativo de Función Pública',
    portal: 'https://www.funcionpublica.gov.co/eva/gestornormativo/',
    cobertura: 'Corpus principal: Constitución, leyes, decretos, códigos y actos nacionales con texto articulado, notas de vigencia y temas oficiales.',
    limitaciones: 'No cubre todos los actos de reguladores ni de entes territoriales; sus notas son del editor del portal.',
  },
  {
    clave: 'suin',
    nombre: 'SUIN-Juriscol',
    portal: 'https://www.suin-juriscol.gov.co/',
    cobertura: 'Ficha de vigencia y texto de normas nacionales; providencias asociadas a cada norma.',
    limitaciones: 'El portal responde lento o se cae a ratos; su estado de vigencia se cita tal cual, nunca se deduce.',
    capacidades: ['buscar', 'leer', 'ficha'],
  },
  {
    clave: 'senado',
    nombre: 'Secretaría del Senado',
    portal: 'http://www.secretariasenado.gov.co/',
    cobertura: 'Leyes, códigos y colecciones parlamentarias con notas de vigencia de la Secretaría del Senado.',
    limitaciones: 'Solo sirve HTTP plano; las notas son del editor del Senado y no sustituyen el Diario Oficial.',
  },
  {
    clave: 'dian',
    nombre: 'Normograma de la DIAN',
    portal: 'https://normograma.dian.gov.co/',
    cobertura: 'Normativa tributaria, aduanera y cambiaria, conceptos y circulares de la DIAN; respaldo de normas que el Gestor no tiene.',
    limitaciones: 'Sus notas de vigencia y concordancias son del editor del normograma; se trasladan sin afirmar vigencia.',
  },
  {
    clave: 'creg',
    nombre: 'Normograma de la CREG',
    portal: 'https://gestornormativo.creg.gov.co/',
    cobertura: 'Resoluciones, circulares y conceptos de la Comisión de Regulación de Energía y Gas.',
    limitaciones: 'Sus notas de vigencia son del editor del normograma; los anexos en PDF aparte no siempre se leen.',
  },
] as const satisfies ReadonlyArray<Propia>).map((d: Propia): DescriptorFuente => ({ dominio: 'norma', capacidades: ['buscar', 'leer'], ...d }))

function deAdaptador(a: Adaptador): DescriptorFuente {
  return {
    dominio: 'norma',
    clave: a.id,
    nombre: a.nombre,
    portal: a.portal,
    cobertura: a.cobertura,
    limitaciones: 'advertencia' in a ? a.advertencia : a.limitaciones,
    capacidades: a.bloqueada ? ['buscar'] : ['buscar', 'leer'],
  }
}

export function descriptoresDeNorma(): ReadonlyArray<DescriptorFuente> {
  return [...PROPIAS, ...ADAPTADORES.map(deAdaptador)]
}

export function anexoDeCobertura(): string {
  return [
    `## Cobertura por área jurídica (${COBERTURA.length} áreas)`,
    ...COBERTURA.map((c) => `- ${c.area}: ${c.fuentes.join(', ')} (tipos: ${c.tipos.join(', ')})`),
    '',
    '## Áreas sin fuente pública dedicada',
    `Ninguna: las ${COBERTURA.length} áreas tienen al menos una fuente pública asignada en el catálogo.`,
  ].join('\n')
}
