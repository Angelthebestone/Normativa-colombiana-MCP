import { sinTildes } from '../parse/texto.ts'

type Institucion = { readonly id: string; readonly alias: ReadonlyArray<string> }

export const INSTITUCIONES: ReadonlyArray<Institucion> = [
  { id: 'creg', alias: ['creg', 'comision de regulacion de energia y gas'] },
  { id: 'upme', alias: ['upme', 'unidad de planeacion minero energetica'] },
  { id: 'anh', alias: ['anh', 'agencia nacional de hidrocarburos'] },
  { id: 'anla', alias: ['anla', 'autoridad nacional de licencias ambientales'] },
  { id: 'dian', alias: ['dian', 'direccion de impuestos y aduanas nacionales'] },
  { id: 'minagricultura', alias: ['minagricultura', 'ministerio de agricultura'] },
  { id: 'minenergia', alias: ['minenergia', 'ministerio de minas y energia'] },
  { id: 'ica', alias: ['ica', 'instituto colombiano agropecuario'] },
  { id: 'anm', alias: ['anm', 'agencia nacional de mineria'] },
  { id: 'ant', alias: ['ant', 'agencia nacional de tierras'] },
  { id: 'supersociedades', alias: ['supersociedades', 'superintendencia de sociedades'] },
  { id: 'sic', alias: ['sic', 'superintendencia de industria y comercio'] },
  { id: 'invima', alias: ['invima'] },
  { id: 'superfinanciera', alias: ['superfinanciera', 'superintendencia financiera'] },
  { id: 'supersalud', alias: ['supersalud', 'superintendencia nacional de salud'] },
  { id: 'mintrabajo', alias: ['mintrabajo', 'ministerio del trabajo'] },
  { id: 'mineducacion', alias: ['mineducacion', 'ministerio de educacion'] },
  { id: 'mintic', alias: ['mintic', 'ministerio de tecnologias de la informacion y las comunicaciones'] },
  { id: 'cancilleria', alias: ['cancilleria', 'mre', 'ministerio de relaciones exteriores'] },
  { id: 'minciencias', alias: ['minciencias', 'ministerio de ciencia tecnologia e innovacion'] },
  { id: 'mincit', alias: ['mincit', 'ministerio de comercio', 'mincomercio'] },
  { id: 'ansv', alias: ['ansv', 'agencia nacional de seguridad vial'] },
  { id: 'supertransporte', alias: ['supertransporte', 'superintendencia de transporte'] },
  { id: 'mintransporte', alias: ['mintransporte', 'ministerio de transporte'] },
  { id: 'unidadvictimas', alias: ['unidadvictimas', 'unidad para las victimas'] },
  { id: 'parques', alias: ['parques', 'parques nacionales'] },
  { id: 'ancp', alias: ['ancp', 'cce', 'ancp-cce', 'colombia compra eficiente'] },
  { id: 'minsalud', alias: ['minsalud', 'ministerio de salud', 'ministerio de salud y proteccion social'] },
  { id: 'supersolidaria', alias: ['supersolidaria', 'superintendencia de la economia solidaria', 'economia solidaria'] },
  { id: 'superservicios', alias: ['superservicios', 'sspd', 'superintendencia de servicios publicos', 'superintendencia de servicios publicos domiciliarios'] },
  { id: 'auditoria', alias: ['auditoria', 'agr', 'auditoria general', 'auditoria general de la republica'] },
  { id: 'minvivienda', alias: ['minvivienda', 'ministerio de vivienda', 'ministerio de vivienda ciudad y territorio'] },
  { id: 'snr', alias: ['snr', 'supernotariado', 'superintendencia de notariado y registro'] },
  { id: 'aerocivil', alias: ['aerocivil', 'aeronautica civil'] },
  { id: 'icbf', alias: ['icbf', 'instituto colombiano de bienestar familiar', 'bienestar familiar'] },
  { id: 'dnda', alias: ['dnda', 'derecho de autor', 'direccion nacional de derecho de autor'] },
  { id: 'cne', alias: ['cne', 'consejo nacional electoral'] },
  { id: 'procuraduria', alias: ['procuraduria', 'pgn', 'procuraduria general', 'procuraduria general de la nacion'] },
  { id: 'cndj', alias: ['cndj', 'comision nacional de disciplina judicial', 'disciplina judicial'] },
  { id: 'inpec', alias: ['inpec', 'instituto nacional penitenciario y carcelario'] },
  { id: 'minambiente', alias: ['minambiente', 'ministerio de ambiente', 'ministerio de ambiente y desarrollo sostenible'] },
  { id: 'jep', alias: ['jep', 'jurisdiccion especial para la paz'] },
  { id: 'mindeporte', alias: ['mindeporte', 'ministerio del deporte', 'coldeportes'] },
  { id: 'dimar', alias: ['dimar', 'direccion general maritima'] },
  { id: 'fogafin', alias: ['fogafin', 'fondo de garantias de instituciones financieras'] },
  { id: 'dnp', alias: ['dnp', 'departamento nacional de planeacion', 'planeacion nacional'] },
  { id: 'senado', alias: ['senado', 'secretaria del senado', 'congreso', 'congreso de la republica'] },
  { id: 'sic_actos', alias: ['sic_actos', 'sic actos', 'actos sic', 'sanciones sic', 'buscador de actos sic'] },
  { id: 'sic_gaceta', alias: ['sic_gaceta', 'gaceta sic', 'gaceta propiedad industrial', 'sipi'] },
]

export const normalizarNombre = (s: string): string => sinTildes(s).toLowerCase().replace(/\s+/g, ' ').trim()

export const PATRON_INSTITUCION = INSTITUCIONES.flatMap((i) => i.alias)
  .sort((a, b) => b.length - a.length)
  .join('|')

export const institucionDe = (nombre: string): Institucion | undefined => {
  const buscado = normalizarNombre(nombre)
  return INSTITUCIONES.find((i) => i.id === buscado || i.alias.includes(buscado))
}

const RE_ALIAS = new Map<string, RegExp>()

const regexAlias = (alias: string): RegExp => {
  let re = RE_ALIAS.get(alias)
  if (!re) {
    re = new RegExp(String.raw`\b${alias}\b`)
    RE_ALIAS.set(alias, re)
  }
  return re
}

export const nombraInstitucion = (texto: string, i: Institucion): boolean => {
  const heno = normalizarNombre(texto)
  return i.alias.some((a) => regexAlias(a).test(heno))
}
