/** El tamaño de una lectura por trozos, común a norma y jurisprudencia. */
import type { Notas } from './compacta.ts'

// Decisión de diseño, no medida: lo que un modelo lee de una vez sin perder el hilo.
export const CARACTERES_POR_DEFECTO = 8000
export const CARACTERES_MINIMOS = 200
export const CARACTERES_MAXIMOS = 40_000

type Ajustes = {
  readonly buscar?: string | undefined
  readonly exacto: boolean
  readonly notas: Notas
  readonly cabecera: boolean
  readonly limite: number
}

/**
 * Los argumentos que el «Trozo siguiente» repite para que la lectura siga con los mismos ajustes; `buscar` va
 * escapado como JSON para que unas comillas no rompan la llamada sugerida.
 *
 * @example argumentosDeReanudacion({ buscar: 'a"b', exacto: true, notas: 'ninguna', cabecera: false, limite: 3000 })
 * // ['buscar="a\\"b"', 'exacto=true', 'notas="ninguna"', 'limite_caracteres=3000']
 */
export function argumentosDeReanudacion(a: Ajustes): ReadonlyArray<string> {
  return [
    ...(a.buscar ? [`buscar=${JSON.stringify(a.buscar)}`] : []),
    ...(a.buscar && a.exacto ? ['exacto=true'] : []),
    ...(a.notas === 'resumen' ? [] : [`notas="${a.notas}"`]),
    ...(a.cabecera ? ['cabecera=true'] : []),
    ...(a.limite === CARACTERES_POR_DEFECTO ? [] : [`limite_caracteres=${a.limite}`]),
  ]
}
