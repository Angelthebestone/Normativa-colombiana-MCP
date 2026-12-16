/** Descriptores del dominio `jurisprudencia`: una entrada por corte, sin mover sus adaptadores. */
import type { DescriptorFuente } from '../../nucleo/dominios/tipos.ts'

const providencias = (d: Omit<DescriptorFuente, 'dominio' | 'acceso'>): DescriptorFuente => ({
  ...d,
  dominio: 'jurisprudencia',
  acceso: 'publico',
})

export const DESCRIPTORES_JURISPRUDENCIA: ReadonlyArray<DescriptorFuente> = [
  providencias({
    clave: 'corte',
    nombre: 'Corte Constitucional',
    portal: 'https://www.corteconstitucional.gov.co/relatoria',
    cobertura: 'Sentencias C, T y SU y autos de la relatoría, con secciones y providencias que citan una sentencia.',
    limitaciones: 'El buscador del portal pagina con tope y puede reducir la consulta a una palabra; la relatoría vieja trae formatos irregulares.',
    capacidades: ['buscar', 'leer'],
  }),
  providencias({
    clave: 'suprema',
    nombre: 'Corte Suprema de Justicia',
    portal: 'https://consultaprovidenciasbk.cortesuprema.gov.co/',
    cobertura: 'Providencias de las salas de la Corte Suprema por sala, palabras o tema.',
    limitaciones: 'La sala es obligatoria; no busca por radicado y su índice puede casar frases ausentes del documento.',
    capacidades: ['buscar', 'leer'],
  }),
  providencias({
    clave: 'consejo',
    nombre: 'Consejo de Estado (SAMAI)',
    portal: 'https://samai.consejodeestado.gov.co',
    cobertura: 'Providencias del Consejo de Estado por radicado, palabras o identificador de SAMAI.',
    limitaciones: 'Algunas providencias solo están como PDF escaneado; el radicado es la referencia para citar.',
    capacidades: ['buscar', 'leer'],
  }),
  providencias({
    clave: 'sic_relatoria',
    nombre: 'Relatoría de la SIC',
    portal: 'https://relatoria.sic.gov.co',
    cobertura: 'Fallos de la Delegatura para Asuntos Jurisdiccionales de la SIC con texto completo y tesauro.',
    limitaciones: 'Se omiten partes y datos personales; el tesauro solo cubre la relatoría de la SIC.',
    capacidades: ['buscar', 'leer'],
  }),
]
