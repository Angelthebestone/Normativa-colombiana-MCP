import { CanarioError } from './errores.ts'

// Un portal puede responder 200 con el HTML de mantenimiento: el JSON se valida en el borde, no dentro.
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
