export class CanarioError extends Error {
  override readonly name = 'CanarioError'
  constructor(que: string) {
    super(
      `El portal cambió su estructura y esta extensión no pudo leer la respuesta (${que}). No es que no haya resultados: es que no se pudieron interpretar. A veces el portal sirve una página incompleta: reintenta en una hora y, si sigue igual, actualiza la extensión desde https://github.com/Angelthebestone/Normativa-colombiana-MCP/releases`,
    )
  }
}

export class ArgumentoInvalidoError extends Error {
  override readonly name = 'ArgumentoInvalidoError'
}

export class LecturaBloqueadaError extends Error {
  override readonly name = 'LecturaBloqueadaError'
}

/** Rechaza un argumento diciendo por qué si la condición no se cumple. */
export function exigir(condicion: unknown, motivo: string): asserts condicion {
  if (!condicion) throw new ArgumentoInvalidoError(motivo)
}

/** Cierra el rechazo de un pedido: quien consulta sabe que no gastó ninguna petición. */
export const SIN_RED = 'No se consultó ningún portal.'
