import { numeroDe, type Objeto } from '../tipos.ts'

export type Matriz = readonly [number, number, number, number, number, number]

export const IDENTIDAD: Matriz = [1, 0, 0, 1, 0, 0]

/** El número en esa posición, o cero. */
export const numeroA = (ops: ReadonlyArray<Objeto>, i: number): number => numeroDe(ops[i]) ?? 0

export const matrizDe = (ops: ReadonlyArray<Objeto>): Matriz => [numeroA(ops, 0), numeroA(ops, 1), numeroA(ops, 2), numeroA(ops, 3), numeroA(ops, 4), numeroA(ops, 5)]

/** La matriz que declara un diccionario, o `defecto` si no está completa. */
export const matrizO = (valores: ReadonlyArray<Objeto>, defecto: Matriz): Matriz => (valores.length < 6 ? defecto : matrizDe(valores))

export function componer(a: Matriz, b: Matriz): Matriz {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ]
}

export function avanzar(m: Matriz, tx: number, ty: number): Matriz {
  return [m[0], m[1], m[2], m[3], m[0] * tx + m[2] * ty + m[4], m[1] * tx + m[3] * ty + m[5]]
}
