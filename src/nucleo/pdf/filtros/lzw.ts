/** LZWDecode (ISO 32000-1, §7.4.4), con EarlyChange. */
import { PdfIlegibleError } from '../errores.ts'
import { SalidaAcotada } from './limites.ts'
import { aplicarPredictor, type Predictor } from './predictor.ts'

const LIMPIEZA = 256
const FIN = 257

class Bits {
  private pos = 0
  private readonly datos: Uint8Array
  constructor(datos: Uint8Array) {
    this.datos = datos
  }
  leer(n: number): number {
    let valor = 0
    for (let i = 0; i < n; i++) {
      const byte = this.datos[this.pos >> 3]
      if (byte === undefined) return -1
      valor = (valor << 1) | ((byte >> (7 - (this.pos & 7))) & 1)
      this.pos++
    }
    return valor
  }
}

export function lzw(datos: Uint8Array, predictor: Predictor | undefined, earlyChange: number): Uint8Array {
  const bits = new Bits(datos)
  let tamano = 9
  let siguiente = 258
  let tabla: Array<Uint8Array | undefined> = []
  const reiniciar = (): void => {
    tabla = []
    for (let i = 0; i < 256; i++) tabla[i] = Uint8Array.of(i)
    siguiente = 258
    tamano = 9
  }
  reiniciar()
  const salida = new SalidaAcotada('LZWDecode')
  let anterior: Uint8Array | undefined
  for (;;) {
    const codigo = bits.leer(tamano)
    if (codigo < 0) break
    if (codigo === LIMPIEZA) {
      reiniciar()
      anterior = undefined
      continue
    }
    if (codigo === FIN) break
    const conocida = codigo < siguiente ? tabla[codigo] : undefined
    let secuencia: Uint8Array
    if (conocida) {
      secuencia = conocida
    } else if (codigo === siguiente && anterior) {
      secuencia = Uint8Array.from([...anterior, anterior[0] ?? 0])
    } else {
      throw new PdfIlegibleError(`LZWDecode: código ${codigo} fuera de la tabla`)
    }
    salida.escribir(secuencia)
    if (anterior && siguiente < 4096) {
      tabla[siguiente] = Uint8Array.from([...anterior, secuencia[0] ?? 0])
      siguiente++
      const corte = siguiente + earlyChange
      if (corte >= 1 << tamano && tamano < 12) tamano++
    }
    anterior = secuencia
  }
  const salidaBytes = salida.resultado()
  return predictor ? aplicarPredictor(salidaBytes, predictor) : salidaBytes
}
