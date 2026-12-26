import { paraComparar } from '../../nucleo/parse/texto.ts'
import type { FiltroDatos } from './tipos.ts'

const VACIAS = new Set(['a', 'de', 'del', 'el', 'en', 'la', 'las', 'los', 'para', 'por', 'y'])

export const palabrasDe = (s: string): ReadonlyArray<string> =>
  paraComparar(s.replace(/([a-záéíóúñ])([A-Z])/g, '$1 $2')).split(/[^a-z0-9ñ]+/).filter(Boolean)

// Los nombres van en singular o en plural: «precipitaciones» tiene que hallar «Clima_Precipitacion».
/** La palabra sin su plural. */
export const raiz = (termino: string): string => (termino.length > 4 ? termino.replace(/(es|s)$/, '') : termino)

/** Los términos que tienen que aparecer, para las fuentes que se buscan en local. */
export const terminosDe = ({ palabras, tema }: FiltroDatos): ReadonlyArray<string> => palabrasDe(`${palabras ?? ''} ${tema ?? ''}`).filter((t) => !VACIAS.has(t))

/** Si un texto trae todos los términos pedidos, sin importar tildes ni plural; sin términos, casan todos. */
export function casaCon(filtro: FiltroDatos): (texto: string) => boolean {
  const terminos = terminosDe(filtro).map(raiz)
  return (texto) => terminos.every((t) => paraComparar(texto).includes(t))
}

/** Primero los que nombran todos los términos y luego los que los describen. O(elementos × términos). */
export function candidatasDe<T>(todas: ReadonlyArray<T>, filtro: FiltroDatos, textos: { readonly nombre: (x: T) => string; readonly descripcion: (x: T) => string | null | undefined }): ReadonlyArray<T> {
  const casa = casaCon(filtro)
  const porNombre = new Set(todas.filter((x) => casa(textos.nombre(x))))
  return [...porNombre, ...todas.filter((x) => !porNombre.has(x) && casa(`${textos.nombre(x)} ${textos.descripcion(x) ?? ''}`))]
}
