import { elegidasDe, type Eleccion } from '../dominios/lista.ts'
import { INSTITUCIONES } from '../norma/cobertura.ts'

export const DESCARGO = 'Fuente oficial; los datos se publican con propósitos informativos. Verifica siempre en el enlace antes de tomar una decisión.'

/** Las fuentes que una herramienta nombra solo por su clave; las demás se nombran con su descriptor. */
const NOMBRE_CORTO: Readonly<Record<string, string>> = {
  gestor: 'Gestor Normativo',
  corte: 'Corte Constitucional',
  suprema: 'Corte Suprema',
  consejo: 'Consejo de Estado',
  sic_relatoria: 'Relatoría de la SIC',
  jep_relatoria: 'Relatoría de la JEP',
  ccb_laudos: 'Laudos de la Cámara de Comercio de Bogotá',
  supersociedades_relatoria: 'Relatoría de la Supersociedades',
  suin: 'SUIN-Juriscol',
  senado: 'Secretaría del Senado',
  anla: 'ANLA',
}

/** Las claves de las fuentes con herramienta o adaptador propio, en el orden en que se listan. */
export const CLAVES_PROPIAS: ReadonlyArray<string> = [
  'gestor', 'corte', 'suprema', 'consejo', 'sic_relatoria', 'jep_relatoria', 'ccb_laudos', 'supersociedades_relatoria', 'dian', 'suin', 'senado',
  'diario', 'creg', 'anh', 'upme', 'anla', 'secop', 'secop_i', 'multas', 'proponentes', 'proponentes_i', 'paa', 'paa_i', 'datos_gov', 'jcc', 'pep',
  'sigep', 'cvlac', 'sirna', 'copnia', 'confecamaras', 'siis', 'supersoc_estados', 'supersoc_insolvencia', 'dian_comercio', 'sipi_marcas',
  'sipi_patentes', 'sipi_disenos', 'dane', 'ideam', 'upra', 'igac', 'upme_geo', 'transmilenio', 'catastro_bogota', 'xm', 'terridata', 'suit',
  'ckan_bogota', 'siata', 'conalpe', 'banrep', 'banrep_publicaciones', 'snies', 'arancel', 'camara_proyectos', 'senado_proyectos', 'sucop',
  'hts', 'a2m', 'mof_china', 'snice', 'siscomex',
]

/** Qué se consultó y con qué resultado; sin fuente, que no se consultó ninguna. */
export const alcance = (clave?: string, detalle = ''): string => (clave ? `Alcance: consulté ${NOMBRE_CORTO[clave] ?? clave} (${detalle}).` : 'Alcance: sin consultar ninguna fuente.')

const SECTORIALES = INSTITUCIONES.map((i) => i.id).filter((id) => !CLAVES_PROPIAS.includes(id))

/** Las claves que FUENTES sabe apagar, una por fuente. */
export const CLAVES: ReadonlyArray<string> = [...CLAVES_PROPIAS, ...SECTORIALES]

// «-secop» quitaba toda la contratación antes de existir SECOP I y debe seguir haciéndolo.
let eleccion: Eleccion | undefined

export const eleccionDeFuentes = (): Eleccion =>
  (eleccion ??= elegidasDe('FUENTES', { elegibles: CLAVES, implicita: 'gestor', ejemplos: ['corte,suin', '-creg,-mintrabajo'], grupos: { sectorial: SECTORIALES, secop: ['secop', 'secop_i', 'multas', 'proponentes', 'proponentes_i', 'paa', 'paa_i'] } }))

export const activa = (clave: string): boolean => eleccionDeFuentes().activas.has(clave)

/** Lo apagado, con los portales sectoriales resumidos en una línea si no queda ninguno. */
export function apagadas(nombreDe: (clave: string) => string): ReadonlyArray<string> {
  const sinSectoriales = !SECTORIALES.some(activa)
  const claves = CLAVES.filter((k) => !activa(k) && !(sinSectoriales && SECTORIALES.includes(k)))
  return [...claves.map(nombreDe), ...(sinSectoriales ? [`los ${SECTORIALES.length} reguladores sectoriales`] : [])]
}

export const avisoApagada = (clave: string, nombre = NOMBRE_CORTO[clave] ?? clave): string =>
  `${nombre} está DESACTIVADA en esta instalación (variable FUENTES): no se consultó. No es un vacío ni un fallo de la fuente.`
