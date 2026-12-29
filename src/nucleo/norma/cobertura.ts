import { recordando } from '../cache/memoria.ts'
import { sinTildes } from '../parse/texto.ts'

type CoberturaArea = { readonly area: string; readonly fuentes: ReadonlyArray<string>; readonly tipos: ReadonlyArray<string> }

const BASICOS = ['ley', 'decreto', 'resolución']
const NACIONAL = [...BASICOS, 'concepto']
const JURISPRUDENCIA = [...BASICOS, 'sentencia', 'auto']

// Áreas que comparten fuentes, las fuentes y los tipos de documento que publican.
const GRUPOS: ReadonlyArray<readonly [ReadonlyArray<string>, string, ReadonlyArray<string>]> = [
  [['Derecho Constitucional'], 'senado gestor suin corte', JURISPRUDENCIA],
  [['Derecho Procesal Constitucional'], 'gestor suin corte suprema consejo', JURISPRUDENCIA],
  [['Derecho Administrativo'], 'gestor suin consejo', JURISPRUDENCIA],
  [['Derecho Procesal Administrativo'], 'gestor suin consejo corte', JURISPRUDENCIA],
  [['Derecho de la Función Pública'], 'gestor suin consejo', [...NACIONAL, 'sentencia']],
  [['Derecho de la Contratación Estatal'], 'ancp dnp gestor suin consejo', JURISPRUDENCIA],
  [['Derecho Disciplinario'], 'procuraduria cndj gestor suin consejo', [...JURISPRUDENCIA, 'directiva', 'circular', 'acuerdo']],
  [['Derecho Penal', 'Derecho Penal Económico', 'Derecho Penal Militar'], 'gestor suin suprema corte', JURISPRUDENCIA],
  [['Derecho Penitenciario y Carcelario'], 'inpec gestor suin suprema corte', JURISPRUDENCIA],
  [['Derecho Procesal Penal'], 'gestor suin suprema corte', JURISPRUDENCIA],
  [['Derecho Probatorio'], 'gestor suin suprema corte consejo', JURISPRUDENCIA],
  [['Derecho Tributario', 'Derecho Aduanero', 'Derecho Cambiario'], 'dian gestor suin consejo', [...NACIONAL, 'circular', 'sentencia']],
  [['Derecho Fiscal y Presupuestal'], 'auditoria fogafin dnp gestor suin', NACIONAL],
  [['Derecho Electoral'], 'cne gestor suin corte', JURISPRUDENCIA],
  [['Derecho Parlamentario', 'Derecho Policivo'], 'senado gestor suin corte sidn gaceta_congreso', JURISPRUDENCIA],
  [['Derecho Urbanístico'], 'minvivienda gestor suin', NACIONAL],
  [[
    'Derecho Internacional Público',
    'Derecho Internacional Humanitario (DIH)',
    'Derecho de los Derechos Humanos',
    'Derecho Migratorio y de Extranjería',
  ], 'cancilleria gestor suin corte consejo unidadvictimas', JURISPRUDENCIA],
  [['Derecho de la Justicia Transicional'], 'jep jep_relatoria cancilleria gestor suin corte consejo unidadvictimas', [...JURISPRUDENCIA, 'acuerdo']],
  [['Derecho Económico y de Regulación Económica'], 'gestor sic creg superfinanciera minenergia', [...NACIONAL, 'circular']],
  [['Derecho de los Servicios Públicos Domiciliarios'], 'superservicios gestor creg minenergia superfinanciera', [...NACIONAL, 'circular', 'memorando']],
  [['Derecho Propio y Jurisdicción Especial Indígena'], 'gestor suin corte consejo', JURISPRUDENCIA],
  [[
    'Derecho Civil',
    'Derecho de Personas',
    'Derecho de Bienes',
    'Derecho de Obligaciones',
    'Derecho de Contratos',
    'Derecho de Sucesiones',
    'Derecho de Responsabilidad Civil',
  ], 'senado gestor suin suprema corte', JURISPRUDENCIA],
  [['Derecho de Familia', 'Derecho de Infancia y Adolescencia'], 'icbf senado gestor suin suprema corte', JURISPRUDENCIA],
  [[
    'Derecho Comercial o Mercantil',
    'Derecho Societario',
    'Derecho Concursal y de Insolvencia',
  ], 'supersociedades supersociedades_relatoria gestor suin sic', [...NACIONAL, 'circular']],
  [['Derecho Financiero'], 'superfinanciera fogafin gestor suin dian', [...NACIONAL, 'circular']],
  [['Derecho Bancario', 'Derecho Bursátil y del Mercado de Valores', 'Derecho de Seguros'], 'superfinanciera gestor suin dian', [...NACIONAL, 'circular']],
  [['Derecho de la Competencia', 'Derecho del Consumo'], 'sic sic_actos sic_relatoria gestor mincit', [...NACIONAL, 'sentencia']],
  [['Derecho de Propiedad Intelectual'], 'dnda sic sic_actos sic_relatoria gestor mincit', [...NACIONAL, 'sentencia']],
  [['Derecho de Autor'], 'dnda sic sic_relatoria gestor mincit', [...NACIONAL, 'sentencia']],
  [['Derecho de Propiedad Industrial'], 'sic_gaceta sic sic_relatoria gestor mincit', [...NACIONAL, 'gaceta', 'sentencia']],
  [['Derecho Notarial y Registral'], 'snr gestor suin', [...NACIONAL, 'instrucción administrativa', 'circular']],
  [['Derecho Inmobiliario', 'Derecho de la Construcción'], 'minvivienda gestor suin', NACIONAL],
  [['Derecho de Transporte'], 'mintransporte supertransporte ansv', [...BASICOS, 'circular']],
  [['Derecho Marítimo'], 'dimar mintransporte supertransporte ansv', [...BASICOS, 'circular']],
  [['Derecho Aeronáutico'], 'aerocivil mintransporte supertransporte ansv', [...BASICOS, 'rac', 'circular']],
  [['Derecho Internacional Privado'], 'cancilleria gestor suin suprema', JURISPRUDENCIA],
  [[
    'Derecho Laboral Individual',
    'Derecho Laboral Colectivo',
    'Derecho de la Seguridad Social',
    'Derecho Pensional',
    'Derecho de Riesgos Laborales',
    'Derecho Procesal Laboral y de la Seguridad Social',
  ], 'mintrabajo gestor suin suprema corte', JURISPRUDENCIA],
  [['Derecho Agrario y Rural', 'Derecho de Tierras y Restitución'], 'minagricultura ica ant gestor suin', [...BASICOS, 'acuerdo']],
  [['Derecho Ambiental'], 'minambiente anla parques gestor suin', [...BASICOS, 'circular', 'cartilla']],
  [['Derecho Minero', 'Derecho Energético y de Hidrocarburos'], 'anm anm_avisos upme anh creg minenergia gestor', [...BASICOS, 'circular', 'acuerdo']],
  [['Derecho Cooperativo y de Economía Solidaria'], 'supersolidaria gestor suin', [...NACIONAL, 'circular']],
  [[
    'Derecho Procesal Civil',
    'Derecho Arbitral y Mecanismos Alternativos de Solución de Conflictos (MASC)',
  ], 'gestor suin corte suprema consejo ccb_laudos', JURISPRUDENCIA],
  [['Derecho Informático y de las TIC', 'Derecho Digital y de Internet'], 'mintic sic gestor suin corte', JURISPRUDENCIA],
  [['Derecho de Protección de Datos Personales (Habeas Data)'], 'sic_actos mintic sic gestor suin corte', JURISPRUDENCIA],
  [[
    'Derecho de Ciberseguridad',
    'Derecho de la Inteligencia Artificial',
    'Derecho de Telecomunicaciones',
  ], 'mintic sic gestor suin corte', JURISPRUDENCIA],
  [['Derecho Médico y Sanitario', 'Bioderecho y Bioética'], 'minsalud invima supersalud gestor suin', [...NACIONAL, 'circular']],
  [['Derecho Deportivo'], 'mindeporte gestor suin', NACIONAL],
  [['Derecho del Entretenimiento y Medios', 'Derecho de la Moda (Fashion Law)'], 'mintic sic dian mincit gestor', [...NACIONAL, 'circular']],
  [['Derecho Animal', 'Derecho Espacial', 'Derecho Canónico y Eclesiástico'], 'gestor suin corte cancilleria', JURISPRUDENCIA],
]

/** Qué fuentes cubren cada área jurídica y con qué tipos de documento. */
export const COBERTURA: ReadonlyArray<CoberturaArea> = GRUPOS.flatMap(([areas, fuentes, tipos]) => areas.map((area) => ({ area, fuentes: fuentes.split(' '), tipos })))

type Institucion = { readonly id: string; readonly alias: ReadonlyArray<string> }

// Id y alias de cada institución; el id también es un alias.
const ALIAS: Readonly<Record<string, string>> = {
  creg: 'comision de regulacion de energia y gas',
  upme: 'unidad de planeacion minero energetica',
  anh: 'agencia nacional de hidrocarburos',
  anla: 'autoridad nacional de licencias ambientales',
  dian: 'direccion de impuestos y aduanas nacionales',
  minagricultura: 'ministerio de agricultura',
  minenergia: 'ministerio de minas y energia',
  ica: 'instituto colombiano agropecuario',
  anm: 'agencia nacional de mineria',
  ant: 'agencia nacional de tierras',
  supersociedades: 'superintendencia de sociedades',
  sic: 'superintendencia de industria y comercio',
  invima: '',
  superfinanciera: 'superintendencia financiera',
  supersalud: 'superintendencia nacional de salud',
  mintrabajo: 'ministerio del trabajo',
  mineducacion: 'ministerio de educacion',
  mintic: 'ministerio de tecnologias de la informacion y las comunicaciones',
  cancilleria: 'mre|ministerio de relaciones exteriores',
  minciencias: 'ministerio de ciencia tecnologia e innovacion',
  mincit: 'ministerio de comercio|mincomercio',
  ansv: 'agencia nacional de seguridad vial',
  supertransporte: 'superintendencia de transporte',
  mintransporte: 'ministerio de transporte',
  unidadvictimas: 'unidad para las victimas',
  parques: 'parques nacionales',
  ancp: 'cce|ancp-cce|colombia compra eficiente',
  minsalud: 'ministerio de salud|ministerio de salud y proteccion social',
  supersolidaria: 'superintendencia de la economia solidaria|economia solidaria',
  superservicios: 'sspd|superintendencia de servicios publicos|superintendencia de servicios publicos domiciliarios',
  auditoria: 'agr|auditoria general|auditoria general de la republica',
  minvivienda: 'ministerio de vivienda|ministerio de vivienda ciudad y territorio',
  snr: 'supernotariado|superintendencia de notariado y registro',
  aerocivil: 'aeronautica civil',
  icbf: 'instituto colombiano de bienestar familiar|bienestar familiar',
  dnda: 'derecho de autor|direccion nacional de derecho de autor',
  cne: 'consejo nacional electoral',
  procuraduria: 'pgn|procuraduria general|procuraduria general de la nacion',
  cndj: 'comision nacional de disciplina judicial|disciplina judicial',
  inpec: 'instituto nacional penitenciario y carcelario',
  minambiente: 'ministerio de ambiente|ministerio de ambiente y desarrollo sostenible',
  jep: 'jurisdiccion especial para la paz',
  mindeporte: 'ministerio del deporte|coldeportes',
  dimar: 'direccion general maritima',
  fogafin: 'fondo de garantias de instituciones financieras',
  dnp: 'departamento nacional de planeacion|planeacion nacional',
  senado: 'secretaria del senado|congreso|congreso de la republica',
  sic_actos: 'sic actos|actos sic|sanciones sic|buscador de actos sic',
  sic_gaceta: 'gaceta sic|gaceta propiedad industrial|sipi',
  sidn: 'sistema de informacion doctrinario y normativo',
  gaceta_congreso: 'gaceta del congreso|gacetas del congreso',
  anm_avisos: 'avisos anm|notificaciones anm',
}

export const INSTITUCIONES: ReadonlyArray<Institucion> = Object.entries(ALIAS).map(([id, otros]) => ({ id, alias: [id, ...otros.split('|').filter(Boolean)] }))

export const normalizarNombre = (s: string): string => sinTildes(s).toLowerCase().replace(/\s+/g, ' ').trim()

export const PATRON_INSTITUCION = INSTITUCIONES.flatMap((i) => i.alias)
  .sort((a, b) => b.length - a.length)
  .join('|')

export const institucionDe = recordando((nombre): Institucion | undefined => {
  const buscado = normalizarNombre(nombre)
  return INSTITUCIONES.find((i) => i.alias.includes(buscado))
}, 64)

/** Si el texto nombra a la institución por alguno de sus alias, como palabra completa. */
export const nombraInstitucion = (texto: string, { alias }: Institucion): boolean => new RegExp(String.raw`\b(?:${alias.join('|')})\b`).test(normalizarNombre(texto))
