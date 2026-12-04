import { sinTildes } from '../../nucleo/parse/texto.ts'

const normaliza = (s: string): string =>
  sinTildes(s)
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

export const claveActo = (a: { tipo: string; numero: string; anio: string }): string =>
  `${a.tipo}|${a.numero}|${a.anio}`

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
