export const DESCARGO =
  'Fuente oficial; los datos se publican con propósitos informativos. Verifica siempre en el enlace antes de tomar una decisión.'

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
  sectorial: 'reguladores sectoriales',
}

type Uso = { clave: string; detalle?: string }

export function alcance(consultadas: (string | Uso)[], off: readonly string[] = apagadas()): string {
  const usadas = consultadas.map((c) => (typeof c === 'string' ? { clave: c } : c))
  const vistas = new Set(usadas.map((u) => u.clave))
  const si = usadas
    .map((u) => `${NOMBRE_FUENTE[u.clave] ?? u.clave}${u.detalle ? ` (${u.detalle})` : ''}`)
    .join(', ')
  const fuera = Object.entries(NOMBRE_FUENTE).filter(([clave]) => !vistas.has(clave))
  const no = fuera.filter(([clave]) => !off.includes(clave)).map(([, nombre]) => nombre)
  const desactivadas = fuera.filter(([clave]) => off.includes(clave)).map(([, nombre]) => nombre)

  return (
    (usadas.length ? `Alcance: consulté ${si}.` : 'Alcance: sin consultar ninguna fuente.') +
    (no.length ? ` NO consulté ${no.join(', ')}.` : '') +
    (desactivadas.length ? ` Desactivadas en esta instalación, no consultadas: ${desactivadas.join(', ')}.` : '')
  )
}

const APAGABLES = Object.keys(NOMBRE_FUENTE).filter((k) => k !== 'gestor')

// Multi-fuente no va aquí: siguen activas y omiten solo la apagada.
const HERRAMIENTA_DE: Record<string, string> = {
  buscar_jurisprudencia: 'corte',
  buscar_jurisprudencia_suprema: 'suprema',
  buscar_jurisprudencia_consejo_estado: 'consejo',
  buscar_jurisprudencia_sic: 'sic_relatoria',
  buscar_diario_oficial: 'diario',
  linea_jurisprudencial: 'corte',
}

export function leerFuentes(valor = process.env['FUENTES'] ?? ''): Set<string> {
  const fichas = valor
    .split(/[\s,;]+/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
  if (!fichas.length) return new Set(Object.keys(NOMBRE_FUENTE))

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
  const activas = negativas.length ? APAGABLES.filter((k) => !claves.includes(k)) : claves
  return new Set(['gestor', ...activas])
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
