import { quitarStopwords } from './stopwords.ts'

const PALABRAS_POR_NOMBRE = 6
const LETRAS_MINIMAS = 2
const SIGLA_CON_PUNTOS = /(?<![\p{L}\p{N}])((?:\p{L}\.)+\p{L})(?![\p{L}\p{N}])/gu

/** Un texto como literal SoQL: nada de él se interpreta como sintaxis. */
export const literal = (texto: string): string => `'${texto.replace(/'/g, "''")}'`

export function palabrasDeNombre(nombre: string): ReadonlyArray<string> {
  const siglas = new Set<string>()
  const normalizado = nombre.toUpperCase().replace(SIGLA_CON_PUNTOS, (sigla) => {
    const unida = sigla.replace(/\./g, '')
    siglas.add(unida)
    return unida
  })
  const candidatas = normalizado.split(/[^\p{L}\p{N}]+/u).filter((p) => p.length >= LETRAS_MINIMAS)
  const vacias = new Set(quitarStopwords(candidatas.join(' ')).descartadas)
  const utiles = candidatas.filter((p) => siglas.has(p) || !vacias.has(p))
  const palabras = utiles.length ? utiles : candidatas
  return palabras.length ? palabras.slice(0, PALABRAS_POR_NOMBRE) : [nombre.toUpperCase()]
}

/** Las cláusulas de un rango de días completos sobre una columna de fecha y hora. Ejemplo: `entreFechas('firma', { desde: '2024-01-01' })`. */
export const entreFechas = (columna: string, { desde, hasta }: { readonly desde?: string; readonly hasta?: string }): ReadonlyArray<string> => [
  ...(desde ? [`${columna} >= ${literal(`${desde}T00:00:00`)}`] : []),
  ...(hasta ? [`${columna} <= ${literal(`${hasta}T23:59:59.999`)}`] : []),
]
