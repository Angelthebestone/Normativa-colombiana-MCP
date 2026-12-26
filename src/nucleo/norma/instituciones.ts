import { recordando } from '../cache/memoria.ts'
import { sinTildes } from '../parse/texto.ts'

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
