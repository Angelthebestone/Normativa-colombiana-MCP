import type { Notas } from './compacta.ts'

export const CARACTERES_POR_DEFECTO = 8000
export const CARACTERES_MINIMOS = 200
export const CARACTERES_MAXIMOS = 40_000

export const avisoExactoSinBuscar = (exacto: boolean | undefined, buscar: string | undefined): string[] =>
  exacto !== undefined && buscar === undefined ? ['Se ignoró exacto: en una lectura solo se aplica a buscar.'] : []

type Ajustes = {
  readonly buscar?: string | undefined
  readonly exacto: boolean
  readonly notas: Notas
  readonly cabecera: boolean
  readonly limite: number
}

export function argumentosDeReanudacion(a: Ajustes): ReadonlyArray<string> {
  return [
    ...(a.buscar ? [`buscar=${JSON.stringify(a.buscar)}`] : []),
    ...(a.buscar && a.exacto ? ['exacto=true'] : []),
    ...(a.notas === 'resumen' ? [] : [`notas="${a.notas}"`]),
    ...(a.cabecera ? ['cabecera=true'] : []),
    ...(a.limite === CARACTERES_POR_DEFECTO ? [] : [`limite_caracteres=${a.limite}`]),
  ]
}
