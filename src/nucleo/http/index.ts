import { cache } from '../cache/index.ts'
import { crearRed } from './red.ts'

export { crearRed, type Red } from './red.ts'
export { decodificar } from './decodificar.ts'
export { errorDegradado } from './disyuntor.ts'
export type { OpcionesPedir, Respuesta } from './tipos.ts'
export { cuerpoDe, RespuestaNoCompletada, TOPE_BINARIO, TOPE_TEXTO, TopeExcedido, VERSION } from './transporte.ts'

// Singleton por proceso: dos instancias duplicarían el ritmo sobre los portales.
export const red = crearRed({ copias: cache.copias })
export const { anotarFallo, enCola, estadoDe, pedir, pedirBytes, pedirJson, redResumen, restablecer } = red
