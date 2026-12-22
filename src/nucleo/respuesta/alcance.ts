import { elegidasDe, type Eleccion } from '../dominios/lista.ts'
import { INSTITUCIONES } from '../norma/instituciones.ts'

export const DESCARGO = 'Fuente oficial; los datos se publican con propósitos informativos. Verifica siempre en el enlace antes de tomar una decisión.'

/** Las fuentes con nombre propio; las demás son los portales sectoriales, que se nombran en su adaptador. */
export const NOMBRE_FUENTE: Record<string, string> = {
  gestor: 'Gestor Normativo',
  corte: 'Corte Constitucional',
  suprema: 'Corte Suprema',
  consejo: 'Consejo de Estado',
  sic_relatoria: 'Relatoría de la SIC',
  dian: 'DIAN',
  suin: 'SUIN-Juriscol',
  senado: 'Secretaría del Senado',
  diario: 'Diario Oficial',
  creg: 'CREG',
  anh: 'ANH',
  upme: 'UPME',
  anla: 'ANLA',
  secop: 'SECOP II (Colombia Compra Eficiente)',
}

/** Qué se consultó y con qué resultado; sin fuente, que no se consultó ninguna. */
export const alcance = (clave?: string, detalle = ''): string => (clave ? `Alcance: consulté ${NOMBRE_FUENTE[clave] ?? clave} (${detalle}).` : 'Alcance: sin consultar ninguna fuente.')

const SECTORIALES = INSTITUCIONES.map((i) => i.id).filter((id) => !(id in NOMBRE_FUENTE))

/** Las claves que FUENTES sabe apagar, una por fuente. */
export const CLAVES: ReadonlyArray<string> = [...Object.keys(NOMBRE_FUENTE), ...SECTORIALES]

let eleccion: Eleccion | undefined

export const eleccionDeFuentes = (): Eleccion =>
  (eleccion ??= elegidasDe('FUENTES', { elegibles: CLAVES, implicita: 'gestor', ejemplos: ['corte,suin', '-creg,-mintrabajo'], grupos: { sectorial: SECTORIALES } }))

export const activa = (clave: string): boolean => eleccionDeFuentes().activas.has(clave)

/** Lo apagado, con los portales sectoriales resumidos en una línea si no queda ninguno. */
export function apagadas(nombreDe: (clave: string) => string): ReadonlyArray<string> {
  const sinSectoriales = !SECTORIALES.some(activa)
  const claves = CLAVES.filter((k) => !activa(k) && !(sinSectoriales && SECTORIALES.includes(k)))
  return [...claves.map(nombreDe), ...(sinSectoriales ? [`los ${SECTORIALES.length} reguladores sectoriales`] : [])]
}

export const avisoApagada = (clave: string, nombre = NOMBRE_FUENTE[clave] ?? clave): string =>
  `${nombre} está DESACTIVADA en esta instalación (variable FUENTES): no se consultó. No es un vacío ni un fallo de la fuente.`
