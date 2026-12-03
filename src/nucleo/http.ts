import { cache } from './cache.ts'
import { crearRed } from './http/red.ts'

export { crearRed, type Red } from './http/red.ts'
export { decodificar } from './http/decodificar.ts'
export { errorDegradado } from './http/disyuntor.ts'
export type { OpcionesPedir, Respuesta } from './http/tipos.ts'
export { cuerpoDe, TOPE_BINARIO, TOPE_TEXTO, TopeExcedido, VERSION } from './http/transporte.ts'

/** Una sola por proceso: dos instancias duplicarían el ritmo sobre los portales. */
export const red = crearRed({ copias: cache.copias })
export const { anotarFallo, enCola, estadoDe, pedir, pedirBytes, pedirJson, redResumen, restablecer, ritmoPorDominio } = red
