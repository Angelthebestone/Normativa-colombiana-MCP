import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { directorioDeCache } from '../nucleo/cache/disco.ts'

const FORMA = /^\d+\.\d+\.\d+$/
const ROTA = 'rota'

export type Descargada = { readonly version: string; readonly dir: string; readonly rota: boolean }

/** Solo un «true» explícito la enciende: npx ya se actualiza con @latest y un checkout local no debe cambiar de código solo. */
export const seActualizaSola = (): boolean => process.env['ACTUALIZACION_AUTOMATICA']?.trim().toLowerCase() === 'true'

export const esVersion = (v: string): boolean => FORMA.test(v)

/** @example esPosterior('2.10.0', '2.9.1') // true */
export function esPosterior(nueva: string, actual: string): boolean {
  const [a, b] = [nueva, actual].map((v) => v.split('.').map((n) => Number(n) || 0))
  const i = [0, 1, 2].find((k) => (a?.[k] ?? 0) !== (b?.[k] ?? 0))
  return i !== undefined && (a?.[i] ?? 0) > (b?.[i] ?? 0)
}

/** Dónde se guardan las versiones descargadas; nada si la caché de disco está apagada. */
export function carpetaDeVersiones(): string | undefined {
  const cache = directorioDeCache()
  return cache ? join(cache, 'versiones') : undefined
}

/** Las versiones descargadas, de la más nueva a la más vieja. */
export function descargadas(): ReadonlyArray<Descargada> {
  const raiz = carpetaDeVersiones()
  if (!raiz || !existsSync(raiz)) return []
  return readdirSync(raiz)
    .filter(esVersion)
    .sort((a, b) => (esPosterior(a, b) ? -1 : 1))
    .map((version) => ({ version, dir: join(raiz, version), rota: existsSync(join(raiz, version, ROTA)) }))
}

/** Marca una versión que no arrancó para no volver a cargarla ni a descargarla. */
export const marcarRota = ({ dir }: Descargada): void => writeFileSync(join(dir, ROTA), '')
