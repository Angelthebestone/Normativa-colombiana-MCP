import { z } from 'zod'
import { CanarioError } from './errores.ts'

export function jsonDe<T>(cuerpo: string, que: string): T {
  try {
    return JSON.parse(cuerpo) as T
  } catch {
    throw new CanarioError(`${que} no llegó como JSON`)
  }
}

export function objetoJson<T extends object>(cuerpo: string, que: string): T {
  const datos = jsonDe<unknown>(cuerpo, que)
  if (datos === null || typeof datos !== 'object') throw new CanarioError(`${que} no llegó como objeto`)
  return datos as T
}

export function listaJson<T>(cuerpo: string, que: string): T[] {
  const datos = jsonDe<unknown>(cuerpo, que)
  if (!Array.isArray(datos)) throw new CanarioError(`${que} no llegó como lista`)
  return datos as T[]
}

/** Lo que trae un portal, con la forma comprobada; dice qué campo dejó de llegar. */
export function conForma<S extends z.ZodTypeAny>(forma: S, datos: unknown, que: string): z.output<S> {
  const r = forma.safeParse(datos)
  if (r.success) return r.data
  const [fallo] = r.error.issues
  throw new CanarioError(`${que} ya no trae ${fallo?.path.join('.') || 'la forma esperada'} (${fallo?.message ?? ''})`)
}

/** El cuerpo JSON de una respuesta con la forma comprobada. */
export const jsonConForma = <S extends z.ZodTypeAny>(forma: S, cuerpo: string, que: string): z.output<S> => conForma(forma, jsonDe<unknown>(cuerpo, que), que)

/** Un texto que el portal puede no traer o traer nulo. */
export const TEXTO_OPCIONAL = z.string().nullish()

/** Un texto opcional que además llega con espacios a los lados. */
export const TEXTO_OPCIONAL_RECORTADO = z.string().trim().nullish()

/** Una cifra que el portal publica como número o como texto. */
export const CIFRA_OPCIONAL = z.union([z.number(), z.string()]).nullish()
