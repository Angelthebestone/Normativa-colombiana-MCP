import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { mensajeDe, registrar } from '../registro.ts'

// El Decreto 1625 (6,5 M de caracteres) pasa de 205 a 135 MB de pico con V8 ahorrando memoria, a cambio de CPU (2026-12-21).
export const PAGINA_GRANDE = 5_000_000

// Bun no lleva V8: acepta las banderas sin efecto y no tiene `gc` (medido con la 1.4.5 el 2026-12-22).
export const ES_V8 = process.versions['bun'] === undefined

// Ocioso, V8 no devuelve lo que dejó el análisis: se le pide una recogida ya enviada la respuesta. Corre en un temporizador: si lanzara, cerraría el servidor.
function recoger(): void {
  try {
    setFlagsFromString('--expose-gc')
    runInNewContext('gc')()
    setFlagsFromString('--no-expose-gc')
  } catch (e) {
    registrar({ aviso: 'no se pudo pedir la recogida de memoria', error: mensajeDe(e) })
  }
}

export function conPocaMemoria<T>(grande: boolean, hacer: () => T): T {
  if (grande) setFlagsFromString('--optimize-for-size')
  try {
    return hacer()
  } finally {
    if (grande) {
      setFlagsFromString('--no-optimize-for-size')
      setTimeout(recoger, 1000).unref()
    }
  }
}
