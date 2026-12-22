import { activa, eleccionDeFuentes } from '../respuesta/alcance.ts'
import { elegidasDe, type Eleccion } from './lista.ts'
import { DOMINIOS, HERRAMIENTA_DE_DOMINIO, type Dominio } from './tipos.ts'

let eleccion: Eleccion | undefined

const eleccionDeDominios = (): Eleccion => (eleccion ??= elegidasDe('DOMINIOS', { elegibles: DOMINIOS, implicita: 'norma', ejemplos: ['jurisprudencia,contratacion', '-contratacion'] }))

/** Lo que se ignoró de FUENTES y DOMINIOS; lanza si alguna de las dos no se puede aplicar. */
export const avisosDeControles = (): ReadonlyArray<string> => [eleccionDeFuentes(), eleccionDeDominios()].flatMap((e) => e.aviso ?? [])

/** Por qué no se publica la herramienta de un dominio en esta instalación; nada si se publica. */
export function omisionDe(dominio: Dominio, fuentes: ReadonlyArray<string>): string | undefined {
  const quien = `${HERRAMIENTA_DE_DOMINIO[dominio]} (dominio ${dominio}`
  if (!eleccionDeDominios().activas.has(dominio)) return `${quien} apagado con DOMINIOS)`
  return fuentes.some(activa) ? undefined : `${quien} sin fuentes activas en FUENTES)`
}
