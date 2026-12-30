import type { Tramo } from './dominios/portal.ts'
import { pedir } from './http/index.ts'
import { CanarioError } from './parse/errores.ts'
import { listaJson } from './parse/json.ts'

const PORTAL = 'https://www.datos.gov.co'

export type Fila = Readonly<Record<string, unknown>>

/** La página pública de un conjunto. Ejemplo: `conjuntoDe('jbjy-vk9h')` → `https://www.datos.gov.co/d/jbjy-vk9h`. */
export const conjuntoDe = (recurso: string): string => `${PORTAL}/d/${recurso}`

/** El cuerpo de una respuesta de datos.gov.co, o el error que dice qué hacer: esquema roto, consulta bloqueada o portal caído. */
export function cuerpoSocrata({ status, cuerpo }: { readonly status: number; readonly cuerpo: string }, que: string): string {
  if (status === 200) return cuerpo
  if (status === 400 && cuerpo.includes('query.soql.no-such-column')) {
    throw new CanarioError(`${que}: ya no existe la columna "${/"column"\s*:\s*"([^"]+)"/.exec(cuerpo)?.[1] ?? '?'}"`)
  }
  if (status === 403) throw new Error(`${que}: el cortafuegos de datos.gov.co rechazó la consulta (HTTP 403). Repite con otras palabras.`)
  if (status === 404) throw new CanarioError(`${que}: el recurso ya no existe en datos.gov.co`)
  throw new Error(`${que}: datos.gov.co respondió HTTP ${status}. Reintenta más tarde.`)
}

/** Cómo se nombra un conjunto en los errores. @example rotuloDe('SECOP II', 'jbjy-vk9h') // 'SECOP II (recurso jbjy-vk9h de datos.gov.co)' */
export const rotuloDe = (nombre: string, recurso: string): string => `${nombre} (recurso ${recurso} de datos.gov.co)`

const esFila = (f: unknown): f is Fila => typeof f === 'object' && f !== null && !Array.isArray(f)

/** Las filas que casan una consulta SoQL. Ejemplo: `filasDe('jbjy-vk9h', { $limit: '1' }, 'SECOP II')`. */
export async function filasDe(recurso: string, consulta: Readonly<Record<string, string>>, que: string): Promise<ReadonlyArray<Fila>> {
  const r = await pedir(`${PORTAL}/resource/${recurso}.json?${new URLSearchParams(consulta).toString()}`, { accept: 'application/json' })
  const filas = listaJson<unknown>(cuerpoSocrata(r, que), que)
  if (!filas.every(esFila)) throw new CanarioError(`${que}: filas que no son objetos`)
  return filas
}

type Paginada = {
  readonly columnas: string
  readonly orden: string
  readonly donde?: ReadonlyArray<string | false | undefined>
  readonly texto?: ReadonlyArray<string | undefined>
  readonly agrupar?: string
}

/** Los parámetros de una página de un conjunto, con una fila de más para saber si hay otra; `texto` va al índice del portal. */
export function consultaPaginada({ columnas, orden, donde = [], texto = [], agrupar }: Paginada, { desde, cuantos }: Tramo): Readonly<Record<string, string>> {
  const [clausula, palabras] = [donde.filter(Boolean).join(' AND '), texto.filter(Boolean).join(' ')]
  return {
    $select: columnas,
    $order: orden,
    $limit: String(cuantos + 1),
    $offset: String(desde),
    ...(agrupar ? { $group: agrupar } : {}),
    ...(clausula ? { $where: clausula } : {}),
    ...(palabras ? { $q: palabras } : {}),
  }
}
