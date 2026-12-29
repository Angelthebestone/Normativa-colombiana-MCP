import { constants, inflateRawSync, inflateSync } from 'node:zlib'
import { ImagenNoSoportadaError, PdfIlegibleError, type Diccionario, numeroEn } from './tipos.ts'
import { esBlanco } from './lexico.ts'

const MB = 1024 * 1024
const TOPE_DESCOMPRIDO = 64 * MB

const errorDeTope = (que: string): PdfIlegibleError =>
  new PdfIlegibleError(`${que} produce más de ${TOPE_DESCOMPRIDO / MB} MB al descomprimir: el flujo es una bomba de compresión`)

/** Junta lo que va descomprimiendo un filtro y se niega a pasar del tope. */
class SalidaAcotada {
  readonly #trozos: Uint8Array[] = []
  readonly #filtro: string
  #largo = 0
  constructor(filtro: string) {
    this.#filtro = filtro
  }

  escribir(bytes: Uint8Array): void {
    this.#largo += bytes.length
    if (this.#largo > TOPE_DESCOMPRIDO) throw errorDeTope(this.#filtro)
    this.#trozos.push(bytes)
  }

  resultado(): Uint8Array {
    return Buffer.concat(this.#trozos, this.#largo)
  }
}

function paeth(a: number, b: number, c: number): number {
  const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)]
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

/** Lo que cada filtro de PNG suma a un byte según el de la izquierda, el de arriba y el de arriba a la izquierda. */
const FILTROS_PNG: ReadonlyArray<(izq: number, arriba: number, esquina: number) => number> = [() => 0, (izq) => izq, (_, arriba) => arriba, (izq, arriba) => (izq + arriba) >> 1, paeth]

function deshacerPng(datos: Uint8Array, paso: number, porFila: number): Uint8Array {
  const filas = Math.floor(datos.length / (porFila + 1))
  const salida = new Uint8Array(filas * porFila)
  for (let y = 0; y < filas; y++) {
    const origen = y * (porFila + 1)
    const destino = y * porFila
    const sumando = FILTROS_PNG[datos[origen]!] ?? paeth
    for (let i = 0; i < porFila; i++) {
      const arriba = y ? salida[destino + i - porFila]! : 0
      const izq = i >= paso ? salida[destino + i - paso]! : 0
      const esquina = y && i >= paso ? salida[destino + i - porFila - paso]! : 0
      salida[destino + i] = datos[origen + 1 + i]! + sumando(izq, arriba, esquina)
    }
  }
  return salida
}

function deshacerTiff(datos: Uint8Array, paso: number, porFila: number): Uint8Array {
  const salida = Uint8Array.from(datos)
  for (let y = 0; y + porFila <= salida.length; y += porFila) {
    for (let i = y + paso; i < y + porFila; i++) salida[i]! += salida[i - paso]!
  }
  return salida
}

/** Deshace la predicción de filas que declara /DecodeParms, si declara alguna. */
function sinPredictor(datos: Uint8Array, parms: Diccionario | undefined): Uint8Array {
  const predictor = numeroEn(parms, 'Predictor', 1)
  if (predictor === 1) return datos
  const medida = { Columns: numeroEn(parms, 'Columns', 1), Colors: numeroEn(parms, 'Colors', 1), BitsPerComponent: numeroEn(parms, 'BitsPerComponent', 8) }
  for (const [clave, valor] of Object.entries(medida)) {
    if (!Number.isInteger(valor) || valor < 1) throw new PdfIlegibleError(`/DecodeParms: ${clave}=${valor} no es un entero positivo`)
  }
  const { Columns: columnas, Colors: colores, BitsPerComponent: bits } = medida
  const porFila = Math.ceil((columnas * colores * bits) / 8)
  if (!(porFila <= TOPE_DESCOMPRIDO)) {
    throw new PdfIlegibleError(
      `/DecodeParms: una fila de ${columnas} columnas × ${colores} colores × ${bits} bits pide ${porFila} bytes, más de los ${TOPE_DESCOMPRIDO / (1024 * 1024)} MB que se decodifican`,
    )
  }
  const paso = Math.max(1, Math.ceil((colores * bits) / 8))
  if (predictor >= 10 && predictor <= 15) return deshacerPng(datos, paso, porFila)
  if (predictor !== 2) throw new PdfIlegibleError(`predictor ${predictor} desconocido`)
  if (bits !== 8 && bits !== 16) throw new PdfIlegibleError(`el predictor TIFF con ${bits} bits por componente no está soportado`)
  return deshacerTiff(datos, paso, porFila)
}

const LIMPIEZA = 256
const FIN = 257
const BITS_MINIMOS = 9
const BITS_MAXIMOS = 12
const LITERALES = Array.from({ length: 256 }, (_, i) => Uint8Array.of(i))

function lzw(datos: Uint8Array, cambioTemprano: number): Uint8Array {
  const salida = new SalidaAcotada('LZWDecode')
  let tabla: Uint8Array[] = []
  let anterior: Uint8Array | undefined
  let [ancho, acumulado, disponibles] = [BITS_MINIMOS, 0, 0]
  for (const byte of datos) {
    acumulado = ((acumulado << 8) | byte) & 0xfffff
    disponibles += 8
    if (disponibles < ancho) continue
    disponibles -= ancho
    const codigo = (acumulado >> disponibles) & ((1 << ancho) - 1)
    if (codigo === FIN) break
    if (codigo === LIMPIEZA) {
      ;[tabla, ancho, anterior] = [[], BITS_MINIMOS, undefined]
      continue
    }
    const nuevo = codigo - FIN - 1
    const conocida = codigo < LIMPIEZA ? LITERALES[codigo] : tabla[nuevo]
    if (!conocida && (nuevo !== tabla.length || !anterior)) throw new PdfIlegibleError(`LZWDecode: código ${codigo} fuera de la tabla`)
    const siguiente = anterior && Buffer.concat([anterior, (conocida ?? anterior).subarray(0, 1)])
    const secuencia = conocida ?? siguiente!
    salida.escribir(secuencia)
    if (siguiente && tabla.length + FIN + 1 < 1 << BITS_MAXIMOS) {
      tabla.push(siguiente)
      if (tabla.length + FIN + 1 + cambioTemprano >= 1 << ancho && ancho < BITS_MAXIMOS) ancho++
    }
    anterior = secuencia
  }
  return salida.resultado()
}

// Los códigos de T.4 en orden: los 64 primeros son las carreras 0 a 63 y los demás, los múltiplos de 64 desde 64.
const EXTENDIDAS = `
  00000001000 00000001100 00000001101 000000010010 000000010011 000000010100 000000010101 000000010110 000000010111 000000011100 000000011101 000000011110 000000011111`

const BLANCAS = `
  00110101 000111 0111 1000 1011 1100 1110 1111 10011 10100 00111 01000 001000 000011 110100 110101
  101010 101011 0100111 0001100 0001000 0010111 0000011 0000100 0101000 0101011 0010011 0100100 0011000 00000010 00000011 00011010
  00011011 00010010 00010011 00010100 00010101 00010110 00010111 00101000 00101001 00101010 00101011 00101100 00101101 00000100 00000101 00001010
  00001011 01010010 01010011 01010100 01010101 00100100 00100101 01011000 01011001 01011010 01011011 01001010 01001011 00110010 00110011 00110100
  11011 10010 010111 0110111 00110110 00110111 01100100 01100101 01101000 01100111 011001100 011001101 011010010 011010011 011010100 011010101
  011010110 011010111 011011000 011011001 011011010 011011011 010011000 010011001 010011010 011000 010011011`

const NEGRAS = `
  0000110111 010 11 10 011 0011 0010 00011 000101 000100 0000100 0000101 0000111 00000100 00000111 000011000
  0000010111 0000011000 0000001000 00001100111 00001101000 00001101100 00000110111 00000101000 00000010111 00000011000 000011001010 000011001011 000011001100 000011001101 000001101000 000001101001
  000001101010 000001101011 000011010010 000011010011 000011010100 000011010101 000011010110 000011010111 000001101100 000001101101 000011011010 000011011011 000001010100 000001010101 000001010110 000001010111
  000001100100 000001100101 000001010010 000001010011 000000100100 000000110111 000000111000 000000100111 000000101000 000001011000 000001011001 000000101011 000000101100 000001011010 000001100110 000001100111
  0000001111 000011001000 000011001001 000001011011 000000110011 000000110100 000000110101 0000001101100 0000001101101 0000001001010 0000001001011 0000001001100 0000001001101 0000001110010 0000001110011 0000001110100
  0000001110101 0000001110110 0000001110111 0000001010010 0000001010011 0000001010100 0000001010101 0000001011010 0000001011011 0000001100100 0000001100101`

const BITS_DE_CARRERA = 13

/** Para los próximos 13 bits del flujo, la carrera que empieza ahí y cuántos bits ocupa: `carrera << 4 | bits`, o 0 si no hay código. */
function tabla(codigos: string): Uint16Array {
  const t = new Uint16Array(1 << BITS_DE_CARRERA)
  codigos.trim().split(/\s+/).forEach((codigo, i) => {
    const libres = BITS_DE_CARRERA - codigo.length
    const desde = Number.parseInt(codigo, 2) << libres
    t.fill(((i < 64 ? i : (i - 63) * 64) << 4) | codigo.length, desde, desde + (1 << libres))
  })
  return t
}

const CARRERAS_BLANCAS = tabla(BLANCAS + EXTENDIDAS)
const CARRERAS_NEGRAS = tabla(NEGRAS + EXTENDIDAS)

const CAMBIOS_EXTRA = 16
const AVANCES_NULOS = 8

type OpcionesCcitt = { readonly k: number; readonly columnas: number; readonly filas: number; readonly negroEs1: boolean; readonly alinearBytes: boolean }
type MapaBits = { readonly datos: Uint8Array; readonly ancho: number; readonly alto: number; readonly porFila: number }

const noSoportado = (como: string): ImagenNoSoportadaError => new ImagenNoSoportadaError(`La página escaneada usa CCITTFaxDecode ${como}, que este lector no decodifica.`)
const danado = (que: string): PdfIlegibleError => new PdfIlegibleError(`CCITTFaxDecode: ${que}`)

class Bits {
  #pos = 0
  readonly #datos: Uint8Array
  readonly #total: number
  constructor(datos: Uint8Array) {
    this.#datos = datos
    this.#total = datos.length * 8
  }

  /** Los próximos `n` bits sin avanzar; pasado el final, ceros. */
  ver(n: number): number {
    const i = this.#pos >> 3
    const d = this.#datos
    const ventana = ((d[i] ?? 0) << 16) | ((d[i + 1] ?? 0) << 8) | (d[i + 2] ?? 0)
    return (ventana >> (24 - (this.#pos & 7) - n)) & ((1 << n) - 1)
  }

  /** Avanza `n` bits; falso si no quedaban tantos. */
  avanzar(n: number): boolean {
    this.#pos = Math.min(this.#pos + n, this.#total + 1)
    return this.#pos <= this.#total
  }

  get agotado(): boolean {
    return this.#pos >= this.#total
  }

  alinear(): void {
    this.#pos = (this.#pos + 7) & ~7
  }
}

function carrera(bits: Bits, negra: boolean): number {
  const tabla = negra ? CARRERAS_NEGRAS : CARRERAS_BLANCAS
  for (let total = 0; ; ) {
    const v = tabla[bits.ver(BITS_DE_CARRERA)]!
    if (!bits.avanzar(v & 15 || BITS_DE_CARRERA)) throw danado('el flujo termina dentro de una carrera')
    if (!v) throw danado('carrera sin código en las tablas T.4')
    total += v >> 4
    if (v >> 4 < 64) return total
  }
}

/** Pone a uno los bits de `desde` a `hasta`. */
function blanquear(fila: Uint8Array, desde: number, hasta: number): void {
  for (let i = desde; i < hasta; ) {
    if (!(i & 7) && hasta - i >= 8) {
      fila.fill(0xff, i >> 3, hasta >> 3)
      i = hasta & ~7
    } else {
      fila[i >> 3]! |= 0x80 >> (i & 7)
      i++
    }
  }
}

function pintarFila(fila: Uint8Array, cambios: ReadonlyArray<number>, columnas: number): void {
  let x = 0
  for (let i = 0; i <= cambios.length; i++) {
    const fin = Math.min(Math.max(cambios[i] ?? columnas, x), columnas)
    if (i % 2 === 0) blanquear(fila, x, fin)
    x = fin
  }
}

const PASAR = 'pasar'
const HORIZONTAL = 'horizontal'
// Los modos 2D de T.6: un número es el desplazamiento vertical respecto de la fila anterior.
const MODOS: ReadonlyArray<readonly [codigo: string, modo: number | typeof PASAR | typeof HORIZONTAL]> = [
  ['1', 0], ['011', 1], ['010', -1], ['000011', 2], ['000010', -2], ['0000011', 3], ['0000010', -3], ['001', HORIZONTAL], ['0001', PASAR],
]
const BITS_DE_MODO = 7
const EXTENSION = 1
const MODO_DE = Array.from({ length: 1 << BITS_DE_MODO }, (_, v) => MODOS.find(([codigo]) => v.toString(2).padStart(BITS_DE_MODO, '0').startsWith(codigo)))

function leerModo(bits: Bits): (typeof MODOS)[number][1] | undefined {
  const v = bits.ver(BITS_DE_MODO)
  const m = MODO_DE[v]
  if (!bits.avanzar(m ? m[0].length : BITS_DE_MODO)) return undefined
  if (m) return m[1]
  if (v === EXTENSION) throw noSoportado('en modo de extensión (no se ha visto en el corpus)')
  throw danado('modo 2D desconocido')
}

// El primer cambio de la fila anterior a la derecha de `x` y del color contrario: entre filas solo avanza.
function indiceDeB1(referencia: ReadonlyArray<number>, desde: number, x: number, color: number): number {
  let i = Math.max(0, desde - 1)
  while (i > 0 && referencia[i - 1]! > x) i--
  while (i < referencia.length && referencia[i]! <= x) i++
  return i % 2 === color ? i : i + 1
}

function linea2D(bits: Bits, referencia: ReadonlyArray<number>, columnas: number): number[] {
  const cambios: number[] = []
  let a0 = -1
  let color = 0
  let pegados = 0
  let indice = 0
  while (a0 < columnas) {
    const modo = leerModo(bits)
    if (modo === undefined) {
      if (a0 < 0) return cambios
      throw danado('el flujo termina a mitad de una fila')
    }
    const previo = a0
    if (modo === HORIZONTAL) {
      const a1 = Math.min(Math.max(a0, 0) + carrera(bits, color === 1), columnas)
      a0 = Math.min(a1 + carrera(bits, color === 0), columnas)
      cambios.push(a1, a0)
    } else {
      indice = indiceDeB1(referencia, indice, a0, color)
      a0 = modo === PASAR ? (referencia[indice + 1] ?? columnas) : Math.min(Math.max((referencia[indice] ?? columnas) + modo, 0), columnas)
      if (a0 < previo) throw danado('la línea retrocede (flujo dañado)')
      if (modo !== PASAR) {
        cambios.push(a0)
        color = 1 - color
      }
    }
    pegados = a0 <= previo ? pegados + 1 : 0
    if (pegados > AVANCES_NULOS) throw danado('la línea no avanza (flujo dañado)')
    if (cambios.length > columnas + CAMBIOS_EXTRA) throw danado('la línea cambia más veces que píxeles (flujo dañado)')
  }
  return cambios
}

function linea1D(bits: Bits, columnas: number): number[] {
  const cambios: number[] = []
  let pegados = 0
  for (let x = 0; x < columnas; ) {
    const largo = carrera(bits, cambios.length % 2 === 1)
    pegados = largo ? 0 : pegados + 1
    if (pegados > AVANCES_NULOS / 2) throw danado('la línea no avanza (flujo dañado)')
    x = Math.min(x + largo, columnas)
    cambios.push(x)
  }
  return cambios
}

/** Las filas de una imagen de fax (T.4 de una dimensión o T.6), un bit por píxel. */
export function decodificarCcitt(datos: Uint8Array, o: OpcionesCcitt): MapaBits {
  if (o.k > 0) throw noSoportado(`con K=${o.k} (grupo 3 mixto)`)
  const columnas = Math.max(1, Math.trunc(o.columnas))
  const porFila = Math.ceil(columnas / 8)
  const filas = Math.max(0, Math.trunc(o.filas))
  if (!filas) throw new PdfIlegibleError('CCITTFaxDecode sin /Rows: no se sabe cuántas filas tiene la imagen')
  if (!(porFila * filas <= TOPE_DESCOMPRIDO)) throw errorDeTope(`CCITTFaxDecode (${columnas} columnas × ${filas} filas)`)
  const salida = new Uint8Array(porFila * filas)
  const bits = new Bits(datos)
  let anteriores: number[] = []
  for (let y = 0; y < filas; y++) {
    if (o.alinearBytes) bits.alinear()
    anteriores = o.k < 0 ? linea2D(bits, anteriores, columnas) : linea1D(bits, columnas)
    pintarFila(salida.subarray(y * porFila, (y + 1) * porFila), anteriores, columnas)
    if (bits.agotado) {
      salida.fill(0xff, (y + 1) * porFila)
      break
    }
  }
  if (o.negroEs1) for (let i = 0; i < salida.length; i++) salida[i]! ^= 0xff
  // Los bits que sobran al final de cada fila no son píxeles.
  const mascara = (0xff << (porFila * 8 - columnas)) & 0xff
  if (mascara !== 0xff) for (let i = porFila - 1; i < salida.length; i += porFila) salida[i]! &= mascara
  return { datos: salida, ancho: columnas, alto: filas, porFila }
}

const OPCIONES_ZLIB = { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: TOPE_DESCOMPRIDO }

// CM=8 y control módulo 31 (RFC 1950).
const traeCabeceraZlib = (d: Uint8Array): boolean => ((d[0] ?? 0) & 0x0f) === 8 && (((d[0] ?? 0) << 8) | (d[1] ?? 0)) % 31 === 0

function inflar(datos: Uint8Array): Uint8Array {
  let error: unknown
  // Unos generadores omiten la cabecera zlib y otros declaran en ella una ventana menor que la que usan (Senado 300/26, medido el 2026-12-29).
  const crudo = traeCabeceraZlib(datos) ? datos.subarray(2) : datos
  for (const descomprimir of [() => inflateSync(datos, OPCIONES_ZLIB), () => inflateRawSync(crudo, OPCIONES_ZLIB)]) {
    try {
      return descomprimir()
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
