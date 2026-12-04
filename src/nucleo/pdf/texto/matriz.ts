/** Matrices de PDF (seis números, convención de fila) y sus operaciones. */

export type Matriz = readonly [number, number, number, number, number, number]

export const IDENTIDAD: Matriz = [1, 0, 0, 1, 0, 0]

/**
 * Compone dos matrices: aplica `m2` y luego `m1` (la convención de
 * `Util.transform` de pdf.js, que es la de los operadores: el espacio de la
 * fuente se transforma primero por la matriz de texto y luego por la CTM).
 */
export function componer(m1: Matriz, m2: Matriz): Matriz {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ]
}

/** Traslada en el espacio de la propia matriz (lo que hacen Td, TD, T* y Tm). */
export function avanzarMatriz(m: Matriz, tx: number, ty: number): Matriz {
  return [m[0], m[1], m[2], m[3], m[0] * tx + m[2] * ty + m[4], m[1] * tx + m[3] * ty + m[5]]
}
