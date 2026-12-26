import type { z } from 'zod'
import { CanarioError } from './errores.ts'

export function jsonDe<T>(cuerpo: string, que: string): T {
  try {
    return JSON.parse(cuerpo) as T
  } catch {
    throw new CanarioError(`${que} no llegó como JSON`)
  }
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
