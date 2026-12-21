import { constants, inflateRawSync, inflateSync } from 'node:zlib'
import { PdfIlegibleError } from '../errores.ts'
import { esBlanco } from '../lexico.ts'
import { numeroEn, type Diccionario } from '../tipos.ts'
import { errorDeTope, SalidaAcotada, TOPE_DESCOMPRIDO } from './limites.ts'
import { lzw } from './lzw.ts'
import { sinPredictor } from './predictor.ts'

const OPCIONES_ZLIB = { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: TOPE_DESCOMPRIDO }

function inflar(datos: Uint8Array): Uint8Array {
  let error: unknown
  // Algunos generadores omiten la cabecera zlib: se prueba con ella y sin ella.
  for (const descomprimir of [inflateSync, inflateRawSync]) {
    try {
      return descomprimir(datos, OPCIONES_ZLIB)
    } catch (e) {
      if (e instanceof Error && 'code' in e && e.code === 'ERR_BUFFER_TOO_LARGE') throw errorDeTope('FlateDecode')
      error = e
    }
  }
  throw new PdfIlegibleError(`FlateDecode no descifra el flujo: ${error instanceof Error ? error.message : String(error)}`)
}

function asciiHex(datos: Uint8Array): Uint8Array {
  const fin = datos.indexOf(0x3e)
  const digitos = Buffer.from(datos.subarray(0, fin < 0 ? undefined : fin).filter((b) => !esBlanco(b))).toString('latin1')
  const ajeno = /[^0-9a-f]/i.exec(digitos)
  if (ajeno) throw new PdfIlegibleError(`ASCIIHexDecode: «${ajeno[0]}» no es hexadecimal`)
  return Buffer.from(digitos.length % 2 ? `${digitos}0` : digitos, 'hex')
}

function ascii85(datos: Uint8Array): Uint8Array {
  const salida: number[] = []
  let grupo: number[] = []
  const cerrar = (): void => {
    const valor = [...grupo, 84, 84, 84, 84].slice(0, 5).reduce((v, c) => v * 85 + c, 0)
    for (let k = 0; k < grupo.length - 1; k++) salida.push((valor >>> (24 - 8 * k)) & 0xff)
    grupo = []
  }
  for (const b of datos) {
    if (esBlanco(b)) continue
    if (b === 0x7e) break
    if (b === 0x7a && !grupo.length) {
      salida.push(0, 0, 0, 0)
      continue
    }
    if (b < 0x21 || b > 0x75) throw new PdfIlegibleError(`ASCII85Decode: byte ${b} fuera del alfabeto`)
    if (grupo.push(b - 0x21) === 5) cerrar()
  }
  cerrar()
  return Uint8Array.from(salida)
}

function runLength(datos: Uint8Array): Uint8Array {
  const salida = new SalidaAcotada('RunLengthDecode')
  for (let i = 0; i < datos.length; ) {
    const control = datos[i++]!
    if (control === 128) break
    const literal = control < 128
    salida.escribir(literal ? datos.subarray(i, i + control + 1) : new Uint8Array(257 - control).fill(datos[i] ?? 0))
    i += literal ? control + 1 : 1
  }
  return salida.resultado()
}

type Filtro = (datos: Uint8Array, parms: Diccionario | undefined) => Uint8Array

const flate: Filtro = (datos, parms) => sinPredictor(inflar(datos), parms)
const conLzw: Filtro = (datos, parms) => sinPredictor(lzw(datos, numeroEn(parms, 'EarlyChange', 1)), parms)

const FILTROS: ReadonlyMap<string, Filtro> = new Map([
  ['FlateDecode', flate],
  ['Fl', flate],
  ['LZWDecode', conLzw],
  ['LZW', conLzw],
  ['ASCIIHexDecode', asciiHex],
  ['AHx', asciiHex],
  ['ASCII85Decode', ascii85],
  ['A85', ascii85],
  ['RunLengthDecode', runLength],
  ['RL', runLength],
  ['Crypt', (datos) => datos],
])

/** Los datos de un flujo sin sus filtros, en el orden en que los declara. */
export function aplicarFiltros(datos: Uint8Array, filtros: ReadonlyArray<string>, parms: ReadonlyArray<Diccionario | undefined>): Uint8Array {
  return filtros.reduce((salida, nombre, i) => {
    const filtro = FILTROS.get(nombre)
    if (!filtro) throw new Error(`El flujo usa el filtro /${nombre}, que no es de texto. Los filtros de imagen se leen en imagenes.ts; los desconocidos no se adivinan.`)
    return filtro(salida, parms[i])
  }, datos)
}
