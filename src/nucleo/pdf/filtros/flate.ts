import { constants, inflateRawSync, inflateSync } from 'node:zlib'
import { PdfIlegibleError } from '../errores.ts'
import { errorDeTope, TOPE_DESCOMPRIDO } from './limites.ts'
import { aplicarPredictor, type Predictor } from './predictor.ts'

function excedeElTope(e: unknown): boolean {
  return typeof e === 'object' && e !== null && 'code' in e && e.code === 'ERR_BUFFER_TOO_LARGE'
}

export function inflar(datos: Uint8Array): Uint8Array {
  const opciones = { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: TOPE_DESCOMPRIDO }
  try {
    return inflateSync(datos, opciones)
  } catch (e) {
    if (excedeElTope(e)) throw errorDeTope('FlateDecode')
    try {
      return inflateRawSync(datos, opciones)
    } catch (sinCabecera) {
      if (excedeElTope(sinCabecera)) throw errorDeTope('FlateDecode')
      throw new PdfIlegibleError(`FlateDecode no descifra el flujo: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
}

export function flate(datos: Uint8Array, predictor: Predictor | undefined): Uint8Array {
  const salida = inflar(datos)
  return predictor ? aplicarPredictor(salida, predictor) : salida
}
