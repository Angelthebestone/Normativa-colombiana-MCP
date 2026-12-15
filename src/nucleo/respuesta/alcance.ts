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
}

type Uso = { clave: string; detalle?: string }

export function alcance(consultadas: (string | Uso)[], off: readonly string[] = apagadas()): string {
  const usadas = consultadas.map((c) => (typeof c === 'string' ? { clave: c } : c))
  const vistas = new Set(usadas.map((u) => u.clave))
  const si = usadas
    .map((u) => `${NOMBRE_FUENTE[u.clave] ?? u.clave}${u.detalle ? ` (${u.detalle})` : ''}`)
    .join(', ')
  const sectorialConsultada = [...vistas].some((clave) => CLAVES_SECTORIALES.has(clave))
  const fuera = Object.entries(NOMBRE_FUENTE).filter(
    ([clave]) => !vistas.has(clave) && !CLAVES_SECTORIALES.has(clave) && !(clave === 'sectorial' && sectorialConsultada),
  )
  const no = fuera.filter(([clave]) => !off.includes(clave)).map(([, nombre]) => nombre)
  const desactivadas = fuera.filter(([clave]) => off.includes(clave)).map(([, nombre]) => nombre)

  return (
    (usadas.length ? `Alcance: consulté ${si}.` : 'Alcance: sin consultar ninguna fuente.') +
    (no.length ? ` NO consulté ${no.join(', ')}.` : '') +
    (desactivadas.length ? ` Desactivadas en esta instalación, no consultadas: ${desactivadas.join(', ')}.` : '')
  )
}

const CLAVES_SECTORIALES: ReadonlySet<string> = new Set(Object.keys(SECTORIALES))

const APAGABLES = Object.keys(NOMBRE_FUENTE).filter((k) => k !== 'gestor')

// Multi-fuente no va aquí: siguen activas y omiten solo la apagada.
const HERRAMIENTA_DE: Record<string, string> = {
  buscar_diario_oficial: 'diario',
}

const CACHE_FUENTES = new Map<string, Set<string>>()

export function leerFuentes(valor = process.env['FUENTES'] ?? ''): Set<string> {
  const cacheado = CACHE_FUENTES.get(valor)
  if (cacheado) return cacheado
  const fichas = valor
    .split(/[\s,;]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
  if (!fichas.length) {
    const todas = new Set(Object.keys(NOMBRE_FUENTE))
    CACHE_FUENTES.set(valor, todas)
    return todas
  }

  const negativas = fichas.filter((t) => t.startsWith('-'))
  if (negativas.length && negativas.length !== fichas.length) {
    throw new Error(
      `FUENTES="${valor}" mezcla fuentes que se quieren con fuentes que se quitan (-clave). Usa una forma: ` +
        `"corte,suin" (solo esas, más el Gestor) o "-creg,-anh" (todas menos esas).`,
    )
  }
  const claves = fichas.map((t) => t.replace(/^-/, ''))
  const malas = claves.filter((c) => !APAGABLES.includes(c))
  if (malas.length) {
    const gestor = malas.includes('gestor') ? ' El Gestor Normativo no se puede apagar: es el corpus principal.' : ''
    throw new Error(
      `FUENTES="${valor}": ${malas.map((m) => `"${m}"`).join(', ')} no es una fuente que se pueda elegir.${gestor} ` +
        `Las claves son: ${APAGABLES.join(', ')}.`,
    )
  }
  const apagandoSectorial = negativas.length > 0 && claves.includes('sectorial')
  const activas = negativas.length
    ? APAGABLES.filter((k) => !claves.includes(k) && !(apagandoSectorial && CLAVES_SECTORIALES.has(k)))
    : [...new Set(claves.flatMap((c) => (c === 'sectorial' ? [c, ...CLAVES_SECTORIALES] : [c])))]
  const resultado = new Set(['gestor', ...activas])
  CACHE_FUENTES.set(valor, resultado)
  return resultado
}

export const activa = (clave: string): boolean => leerFuentes().has(clave)

export const apagadas = (): string[] => {
  const on = leerFuentes()
  return APAGABLES.filter((k) => !on.has(k))
}

export function herramientaActiva(nombre: string): boolean {
  const f = HERRAMIENTA_DE[nombre]
  return f === undefined || activa(f)
}

export function avisoApagada(clave: string): string {
  return `${NOMBRE_FUENTE[clave] ?? clave} está DESACTIVADA en esta instalación (variable FUENTES): no se consultó. No es un vacío ni un fallo de la fuente.`
}
