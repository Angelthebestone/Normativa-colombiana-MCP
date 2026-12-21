import { elegidasDe } from '../dominios/lista.ts'

export const DESCARGO = 'Fuente oficial; los datos se publican con propósitos informativos. Verifica siempre en el enlace antes de tomar una decisión.'

const SECTORIALES = {
  ancp: 'ANCP - Colombia Compra Eficiente',
  minsalud: 'MinSalud',
  supersolidaria: 'Supersolidaria',
  superservicios: 'Superservicios',
  auditoria: 'Auditoría General de la República',
  minvivienda: 'MinVivienda',
  snr: 'SNR',
  aerocivil: 'Aerocivil',
  icbf: 'ICBF',
  dnda: 'DNDA',
  cne: 'CNE',
  procuraduria: 'Procuraduría',
  cndj: 'CNDJ',
  inpec: 'INPEC',
  minambiente: 'MinAmbiente',
  jep: 'JEP',
  mindeporte: 'MinDeporte',
  dimar: 'DIMAR',
  fogafin: 'Fogafín',
  dnp: 'DNP',
  sic_actos: 'SIC Actos y Sanciones',
  sic_gaceta: 'SIC Gaceta PI',
}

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
  ...SECTORIALES,
  sectorial: 'reguladores sectoriales',
  secop: 'SECOP II (Colombia Compra Eficiente)',
}

/** Qué se consultó y con qué resultado; sin fuente, que no se consultó ninguna. */
export const alcance = (clave?: string, detalle = ''): string => (clave ? `Alcance: consulté ${NOMBRE_FUENTE[clave] ?? clave} (${detalle}).` : 'Alcance: sin consultar ninguna fuente.')

const APAGABLES = Object.keys(NOMBRE_FUENTE).filter((k) => k !== 'gestor')

let activas: ReadonlySet<string> | undefined

export const leerFuentes = (): ReadonlySet<string> =>
  (activas ??= elegidasDe('FUENTES', {
    elegibles: APAGABLES,
    fija: 'gestor',
    motivo: 'El Gestor Normativo no se puede apagar: es el corpus principal.',
    ejemplos: ['corte,suin', '-creg,-anh'],
    grupos: { sectorial: Object.keys(SECTORIALES) },
  }))

export const activa = (clave: string): boolean => leerFuentes().has(clave)

export const activaComoFuente = (clave: string): boolean => activa(clave in NOMBRE_FUENTE ? clave : 'sectorial')

export const apagadas = (): string[] => APAGABLES.filter((k) => !activa(k))

export const avisoApagada = (clave: string): string =>
  `${NOMBRE_FUENTE[clave] ?? clave} está DESACTIVADA en esta instalación (variable FUENTES): no se consultó. No es un vacío ni un fallo de la fuente.`
