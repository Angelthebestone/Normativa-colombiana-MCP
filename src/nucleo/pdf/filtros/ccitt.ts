import { ImagenNoSoportadaError, PdfIlegibleError } from '../errores.ts'
import { BITS_DE_CARRERA, CARRERAS_BLANCAS, CARRERAS_NEGRAS } from './ccitt_tablas.ts'
import { errorDeTope, TOPE_DESCOMPRIDO } from './limites.ts'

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
