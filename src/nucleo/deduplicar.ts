// "Ley 100 de 1993" y "LEY 100 DE 1993" son el mismo acto con dos enlaces.
import { sinTildes } from './parse/texto.ts'

const normaliza = (s: string): string =>
  sinTildes(s)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

export function deduplicar<T>(items: T[], claveFn: (item: T) => string): { items: T[]; duplicados: number } {
  const vistos = new Set<string>()
  const unicos: T[] = []
  let duplicados = 0
  for (const item of items) {
    const clave = normaliza(claveFn(item))
    if (!clave) {
      unicos.push(item)
      continue
    }
    if (vistos.has(clave)) {
      duplicados++
      continue
    }
    vistos.add(clave)
    unicos.push(item)
  }
  return { items: unicos, duplicados }
}

export const claveActo = (a: { tipo: string; numero: string; anio: string }): string =>
  `${a.tipo}|${a.numero}|${a.anio}`

/** Dice sobre multiconjuntos: dos vacíos son iguales (1); uno vacío, nada en común (0). */
export function dice(A: string[], B: string[]): number {
  if (!A.length && !B.length) return 1
  if (!A.length || !B.length) return 0
  const m = new Map<string, number>()
  for (const x of B) m.set(x, (m.get(x) ?? 0) + 1)
  let inter = 0
  for (const x of A) {
    const c = m.get(x) ?? 0
    if (c > 0) {
      inter++
      m.set(x, c - 1)
    }
  }
  return (2 * inter) / (A.length + B.length)
}

export function similitudEpigrafes(a: string, b: string): number {
  const palabras = (s: string): string[] => normaliza(s).split(' ').filter(Boolean)
  return dice(palabras(a), palabras(b))
}
