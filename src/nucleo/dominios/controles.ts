import { activa } from '../respuesta/alcance.ts'
import { elegidasDe } from './lista.ts'
import { DOMINIOS, HERRAMIENTA_DE_DOMINIO, type Dominio } from './tipos.ts'

const FIJO = 'norma'

let elegidos: ReadonlySet<string> | undefined

export const leerDominios = (): ReadonlySet<string> =>
  (elegidos ??= elegidasDe('DOMINIOS', {
    elegibles: DOMINIOS.filter((d) => d !== FIJO),
    fija: FIJO,
    motivo: 'El dominio norma no se puede apagar: es el corpus principal.',
    ejemplos: ['jurisprudencia,contratacion', '-contratacion'],
  }))

/** Por qué no se publica la herramienta de un dominio en esta instalación; nada si se publica. */
export function omisionDe(dominio: Dominio, fuentes: ReadonlyArray<string>): string | undefined {
  if (dominio === FIJO) return undefined
  const quien = `${HERRAMIENTA_DE_DOMINIO[dominio]} (dominio ${dominio}`
  if (!leerDominios().has(dominio)) return `${quien} apagado con DOMINIOS)`
  return fuentes.some(activa) ? undefined : `${quien} sin fuentes activas en FUENTES)`
}
