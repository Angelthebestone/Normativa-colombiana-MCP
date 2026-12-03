// Qué fuente se consultó y cuál NO: una búsqueda vacía dice que esa Corte no la tiene, no que
// la norma no exista, y adivinar cuál de las dos es lo que este servidor existe para evitar.

/** Cierra toda respuesta; lo comparten el pie de `txt` en `index.ts` y quien fecha su propio índice. */
export const DESCARGO =
  'Fuente oficial; los datos se publican con propósitos informativos. Verifica siempre en el enlace antes de tomar una decisión.'

/** Nombres completos: son los que espera el arnés del proyecto al comprobar el alcance declarado. */
export const NOMBRE_FUENTE: Record<string, string> = {
  gestor: 'Gestor Normativo',
  corte: 'Corte Constitucional',
  suprema: 'Corte Suprema',
  consejo: 'Consejo de Estado',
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

export type Uso = { clave: string; detalle?: string }

/**
/**
 * Lo ausente de `consultadas` se declara no consultado: el vacío de una fuente no es el de las demás. Las apagadas
 * van aparte, porque «no la consulté» y «esta instalación no la tiene» se leen distinto.
 */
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

export const APAGABLES = Object.keys(NOMBRE_FUENTE).filter((k) => k !== 'gestor')

/** Las que cubren varias fuentes no están: se quedan y dejan de consultar la apagada, diciéndolo. */
const HERRAMIENTA_DE: Record<string, string> = {
  buscar_jurisprudencia: 'corte',
  buscar_jurisprudencia_suprema: 'suprema',
  buscar_jurisprudencia_consejo_estado: 'consejo',
  buscar_diario_oficial: 'diario',
  linea_jurisprudencial: 'corte',
}

/**
 * Lee FUENTES (el campo «Fuentes» del .mcpb): dos formas, sin mezclar, las que se quieren (`corte,suin`: el Gestor va
 * siempre) o las que se quitan (`-creg,-anh,-upme`). Una clave desconocida ROMPE el arranque: un `FUENTES=cort`
 * ignorado dejaría la instalación sin la Corte sin que nadie lo supiera.
 */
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

/** `true` si la fuente está encendida. Se relee en cada llamada: FUENTES no cambia en caliente. */
export const activa = (clave: string): boolean => leerFuentes().has(clave)

export const apagadas = (): string[] => {
  const on = leerFuentes()
  return APAGABLES.filter((k) => !on.has(k))
}

/** `true` si la herramienta debe publicarse: su fuente, si es de una sola, está encendida. */
export function herramientaActiva(nombre: string): boolean {
  const f = HERRAMIENTA_DE[nombre]
  return f === undefined || activa(f)
}

/** Deja solo los valores de fuentes encendidas (`fuenteDe` los mapea). */
export function proyectar<T extends string>(valores: readonly T[], fuenteDe: (v: T) => string): [T, ...T[]] {
  const quedan = valores.filter((v) => activa(fuenteDe(v)))
  // El Gestor siempre queda, así que ningún enum que lo lleve se vacía; uno que no lo lleve y se
  // vacíe es un error de configuración que hay que ver.
  if (!quedan.length) throw new Error(`FUENTES deja vacío el enum [${valores.join(', ')}]`)
  return quedan as [T, ...T[]]
}

/** La frase que va en toda respuesta cuando alguna fuente está apagada. */
export function avisoApagada(clave: string): string {
  return `${NOMBRE_FUENTE[clave] ?? clave} está DESACTIVADA en esta instalación (variable FUENTES): no se consultó. No es un vacío ni un fallo de la fuente.`
}
