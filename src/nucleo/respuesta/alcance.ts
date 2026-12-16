import { leerLista, type DefinicionLista, type Lista } from '../dominios/lista.ts'

export const DESCARGO =
  'Fuente oficial; los datos se publican con propósitos informativos. Verifica siempre en el enlace antes de tomar una decisión.'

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
} as const satisfies Record<string, string>

// Nombres completos esperados por el arnés al comprobar el alcance.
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

type Uso = { clave: string; detalle?: string }

/**
 * La línea de alcance de una respuesta de jurisprudencia: solo la corte consultada. Las fuentes no consultadas
 * están en `guia://jurisprudencia` y en `catalogo://fuentes`, para no repetirlas en cada respuesta.
 */
export function alcance(consultadas: (string | Uso)[]): string {
  const usadas = consultadas.map((c) => (typeof c === 'string' ? { clave: c } : c))
  const si = usadas
    .map((u) => `${NOMBRE_FUENTE[u.clave] ?? u.clave}${u.detalle ? ` (${u.detalle})` : ''}`)
    .join(', ')
  return usadas.length ? `Alcance: consulté ${si}.` : 'Alcance: sin consultar ninguna fuente.'
}

const CLAVES_SECTORIALES: ReadonlySet<string> = new Set(Object.keys(SECTORIALES))

const APAGABLES = Object.keys(NOMBRE_FUENTE).filter((k) => k !== 'gestor')

const DEFINICION_FUENTES: DefinicionLista = {
  variable: 'FUENTES',
  elegibles: APAGABLES,
  fija: { clave: 'gestor', motivo: 'El Gestor Normativo no se puede apagar: es el corpus principal.' },
  ejemplos: { positivo: 'corte,suin', negado: '-creg,-anh' },
}

const CACHE_FUENTES = new Map<string, ReadonlySet<string>>()

export function leerFuentes(valor = process.env['FUENTES'] ?? ''): ReadonlySet<string> {
  const cacheado = CACHE_FUENTES.get(valor)
  if (cacheado) return cacheado
  const lista = leerLista(valor, DEFINICION_FUENTES)
  const resultado = new Set(['gestor', ...(lista ? activasDe(lista) : APAGABLES)])
  CACHE_FUENTES.set(valor, resultado)
  return resultado
}

// `sectorial` agrupa a los reguladores: quitarla los quita todos y pedirla los pide todos.
function activasDe({ negada, claves }: Lista): string[] {
  if (negada) {
    const sinSectoriales = claves.includes('sectorial')
    return APAGABLES.filter((k) => !claves.includes(k) && !(sinSectoriales && CLAVES_SECTORIALES.has(k)))
  }
  return [...new Set(claves.flatMap((c) => (c === 'sectorial' ? [c, ...CLAVES_SECTORIALES] : [c])))]
}

export const activa = (clave: string): boolean => leerFuentes().has(clave)

/** Las instituciones sin clave propia en FUENTES se encienden y apagan con `sectorial`. */
export const activaComoFuente = (clave: string): boolean => activa(clave in NOMBRE_FUENTE ? clave : 'sectorial')

export const apagadas = (): string[] => {
  const on = leerFuentes()
  return APAGABLES.filter((k) => !on.has(k))
}

export function avisoApagada(clave: string): string {
  return `${NOMBRE_FUENTE[clave] ?? clave} está DESACTIVADA en esta instalación (variable FUENTES): no se consultó. No es un vacío ni un fallo de la fuente.`
}
