import type { DescriptorFuente } from '../../nucleo/dominios/portal.ts'

const RELATORIAS: ReadonlyArray<Omit<DescriptorFuente, 'dominio' | 'capacidades'>> = [
  {
    clave: 'corte',
    nombre: 'Corte Constitucional',
    portal: 'https://www.corteconstitucional.gov.co/relatoria',
    cobertura: 'Sentencias C, T y SU y autos de la relatoría, con secciones y providencias que citan una sentencia.',
    limitaciones: 'El buscador del portal pagina con tope y puede reducir la consulta a una palabra; la relatoría vieja trae formatos irregulares.',
  },
  {
    clave: 'suprema',
    nombre: 'Corte Suprema de Justicia',
    portal: 'https://consultaprovidenciasbk.cortesuprema.gov.co/',
    cobertura: 'Providencias de las salas de la Corte Suprema por sala, palabras o tema.',
    limitaciones: 'La sala es obligatoria; no busca por radicado y su índice puede casar frases ausentes del documento.',
  },
  {
    clave: 'consejo',
    nombre: 'Consejo de Estado (SAMAI)',
    portal: 'https://samai.consejodeestado.gov.co',
    cobertura: 'Providencias del Consejo de Estado por radicado, palabras o identificador de SAMAI.',
    limitaciones: 'Algunas providencias solo están como PDF escaneado; el radicado es la referencia para citar.',
  },
  {
    clave: 'sic_relatoria',
    nombre: 'Relatoría de la SIC',
    portal: 'https://relatoria.sic.gov.co',
    cobertura: 'Fallos de la Delegatura para Asuntos Jurisdiccionales de la SIC con texto completo y tesauro.',
    limitaciones: 'Se omiten los números de cédula; los nombres salen como los publica la SIC; el tesauro solo cubre la relatoría de la SIC.',
  },
  {
    clave: 'supersociedades_relatoria',
    nombre: 'Relatoría de la Supersociedades',
    portal: 'https://tesauro.supersociedades.gov.co',
    cobertura: 'Sentencias de la Delegatura de Procedimientos Mercantiles y conceptos jurídicos (tipo="concepto") del tesauro de la Superintendencia de Sociedades, con texto.',
    limitaciones: 'No pide ni muestra las partes; las sentencias orales salen por apartados del tesauro; se omiten las cédulas, las cifras sueltas con su forma y los correos personales.',
  },
  {
    clave: 'ccb_laudos',
    nombre: 'Laudos de la Cámara de Comercio de Bogotá',
    portal: 'https://bibliotecadigital.ccb.org.co',
    cobertura: 'Laudos arbitrales publicados en la biblioteca digital de la CCB, por palabras y fechas, con su texto extraído.',
    limitaciones: 'Solo los laudos que la biblioteca publica; el texto es el extraído del PDF por la biblioteca y se omiten las cédulas, las cifras sueltas con su forma y los correos personales.',
  },
  {
    clave: 'jep_relatoria',
    nombre: 'Relatoría de la JEP',
    portal: 'https://relatoria.jep.gov.co',
    cobertura: 'Providencias de la Jurisdicción Especial para la Paz buscadas por palabras de su texto, con sala, expediente y el PDF publicado.',
    limitaciones: 'Exige palabras; la lista omite los nombres de los comparecientes y no filtra por fecha ni sala; el texto sale del PDF y se omiten las cédulas, las cifras sueltas con su forma y los correos personales.',
  },
]

export const DESCRIPTORES_JURISPRUDENCIA: ReadonlyArray<DescriptorFuente> = RELATORIAS.map((d) => ({ dominio: 'jurisprudencia', capacidades: ['buscar', 'leer'], ...d }))
