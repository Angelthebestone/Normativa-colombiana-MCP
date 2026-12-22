import { PdfIlegibleError } from './errores.ts'
import { Flujo, Referencia, type Diccionario, type Objeto } from './tipos.ts'

const PROFUNDIDAD_MAXIMA = 128
// Hasta aquí un entero y una potencia de diez son exactos y su cociente es el número que se escribió.
const CIFRAS_EXACTAS = 15
const CONSTANTES: Readonly<Record<string, Objeto>> = { true: true, false: false, null: null }
const ESCAPES: ReadonlyMap<number, number> = new Map(Object.entries({ n: 10, r: 13, t: 9, b: 8, f: 12 }).map(([c, b]) => [c.charCodeAt(0), b]))

// Qué es cada byte en la sintaxis de PDF: regular, blanco o delimitador.
const REGULAR = 0
const BLANCO = 1
const DELIMITADOR = 2
const CLASE = new Uint8Array(256)
for (const b of [0, 9, 10, 12, 13, 32]) CLASE[b] = BLANCO
for (const c of '()<>[]{}/%') CLASE[c.charCodeAt(0)] = DELIMITADOR

export const esBlanco = (b: number | undefined): boolean => b !== undefined && CLASE[b] === BLANCO
const esRegular = (b: number | undefined): boolean => b !== undefined && CLASE[b] === REGULAR
const esDigito = (b: number): boolean => b >= 0x30 && b <= 0x39
const esSaltoDeLinea = (b: number): boolean => b === 0x0a || b === 0x0d
const valorHex = (b = -1): number => (esDigito(b) ? b - 0x30 : (b | 0x20) >= 0x61 && (b | 0x20) <= 0x66 && b > 0 ? (b | 0x20) - 0x57 : -1)

export const vistaDe = (b: Uint8Array): Buffer => Buffer.from(b.buffer, b.byteOffset, b.byteLength)

/** Lee objetos de PDF desde una posición; `descifrar` se aplica a cada cadena. */
export class Lector {
  pos: number
  readonly #bytes: Buffer
  readonly #descifrar: ((bytes: Uint8Array) => Uint8Array) | undefined

  constructor(bytes: Uint8Array, pos = 0, descifrar?: (bytes: Uint8Array) => Uint8Array) {
    this.#bytes = vistaDe(bytes)
    this.pos = pos
    this.#descifrar = descifrar
  }

  /** El byte actual, o -1 al final. */
  get byte(): number {
    return this.#bytes[this.pos] ?? -1
  }

  byteTras(n: number): number {
    return this.#bytes[this.pos + n] ?? -1
  }

  /** Avanza un byte si es ese. */
  saltar(b: number): boolean {
    if (this.byte !== b) return false
    this.pos++
    return true
  }

  saltarEspacios(): void {
    for (;;) {
      while (esBlanco(this.#bytes[this.pos])) this.pos++
      if (this.byte !== 0x25) return
      while (this.byteTras(0) >= 0 && !esSaltoDeLinea(this.byteTras(0)) && this.byteTras(0) !== 0x0c) this.pos++
    }
  }

  leerPalabra(): string {
    this.saltarEspacios()
    const inicio = this.pos
    while (esRegular(this.#bytes[this.pos])) this.pos++
    return this.#bytes.toString('latin1', inicio, this.pos)
  }

  mirarPalabra(): string {
    const inicio = this.pos
    const palabra = this.leerPalabra()
    this.pos = inicio
    return palabra
  }

  exigirPalabra(esperada: string): void {
    const hallada = this.leerPalabra()
    if (hallada !== esperada) throw new PdfIlegibleError(`esperaba «${esperada}» en la posición ${this.pos} y hallé «${hallada || '(nada)'}»`)
  }

  leerObjeto(conReferencias = true, profundidad = 0): Objeto {
    if (profundidad > PROFUNDIDAD_MAXIMA) throw new PdfIlegibleError(`el objeto anida más de ${PROFUNDIDAD_MAXIMA} niveles en la posición ${this.pos}`)
    this.saltarEspacios()
    const b = this.byte
    if (b === 0x2f) return this.leerNombre()
    if (b === 0x28) return this.#descifrada(this.leerCadenaLiteral())
    if (b === 0x5b) return this.#arreglo(conReferencias, profundidad)
    if (b === 0x3c) return this.byteTras(1) === 0x3c ? this.#diccionario(conReferencias, profundidad) : this.#descifrada(this.leerCadenaHex())
    if (this.enNumero()) return conReferencias ? this.#numeroOReferencia() : this.leerNumero()
    if (b < 0) throw new PdfIlegibleError(`el fichero termina en la posición ${this.pos} y faltaba un objeto`)
    const palabra = this.leerPalabra()
    const constante = CONSTANTES[palabra]
    if (constante === undefined) throw new PdfIlegibleError(`esperaba un objeto en la posición ${this.pos} y hallé «${palabra}»`)
    return constante
  }

  enNumero(): boolean {
    const b = this.byte
    return esDigito(b) || b === 0x2b || b === 0x2d || b === 0x2e
  }

  /** Si empieza un nombre, una cadena, un arreglo o un diccionario. */
  enObjeto(): boolean {
    const b = this.byte
    return b === 0x2f || b === 0x28 || b === 0x3c || b === 0x5b
  }

  #descifrada(bytes: Uint8Array): Uint8Array {
    return this.#descifrar ? this.#descifrar(bytes) : bytes
  }

  leerNombre(): string {
    const inicio = ++this.pos
    while (esRegular(this.#bytes[this.pos])) this.pos++
    const nombre = this.#bytes.toString('latin1', inicio, this.pos)
    return nombre.includes('#') ? nombre.replace(/#([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16))) : nombre
  }

  #escape(salida: number[]): void {
    const b = this.byte
    this.pos++
    if (b >= 0x30 && b <= 0x37) {
      let valor = b - 0x30
      for (let k = 0; k < 2 && this.byte >= 0x30 && this.byte <= 0x37; k++) valor = valor * 8 + (this.#bytes[this.pos++]! - 0x30)
      salida.push(valor & 0xff)
    } else if (b === 0x0d) this.saltar(0x0a)
    else if (b !== 0x0a && b >= 0) salida.push(ESCAPES.get(b) ?? b)
  }

  leerCadenaLiteral(): Uint8Array {
    this.pos++
    const salida: number[] = []
    for (let nivel = 1; ; ) {
      const b = this.byte
      if (b < 0) throw new PdfIlegibleError('una cadena literal no se cierra antes del final del fichero')
      this.pos++
      if (b === 0x5c) {
        this.#escape(salida)
        continue
      }
      if (b === 0x28) nivel++
      if (b === 0x29 && --nivel === 0) return Uint8Array.from(salida)
      if (b === 0x0d) this.saltar(0x0a)
      salida.push(b === 0x0d ? 0x0a : b)
    }
  }

  leerCadenaHex(): Uint8Array {
    this.pos++
    const digitos: number[] = []
    for (; !this.saltar(0x3e); this.pos++) {
      const b = this.byte
      if (b < 0) throw new PdfIlegibleError('una cadena hexadecimal no se cierra antes del final del fichero')
      if (esBlanco(b)) continue
      const v = valorHex(b)
      if (v < 0) throw new PdfIlegibleError(`«${String.fromCharCode(b)}» no es un dígito hexadecimal`)
      digitos.push(v)
    }
    return Uint8Array.from({ length: digitos.length >> 1 }, (_, i) => (digitos[2 * i]! << 4) | digitos[2 * i + 1]!)
  }

  #arreglo(conReferencias: boolean, profundidad: number): ReadonlyArray<Objeto> {
    this.pos++
    const items: Objeto[] = []
    for (;;) {
      this.saltarEspacios()
      if (this.byte < 0) throw new PdfIlegibleError('un arreglo no se cierra antes del final del fichero')
      if (this.saltar(0x5d)) return items
      items.push(this.leerObjeto(conReferencias, profundidad + 1))
    }
  }

  #diccionario(conReferencias: boolean, profundidad: number): Diccionario {
    this.pos += 2
    const campos = new Map<string, Objeto>()
    for (;;) {
      this.saltarEspacios()
      if (this.byte < 0) throw new PdfIlegibleError('un diccionario no se cierra antes del final del fichero')
      if (this.byte === 0x3e && this.byteTras(1) === 0x3e) {
        this.pos += 2
        return campos
      }
      if (this.byte !== 0x2f) throw new PdfIlegibleError(`esperaba una clave de diccionario en la posición ${this.pos}`)
      campos.set(this.leerNombre(), this.leerObjeto(conReferencias, profundidad + 1))
    }
  }

  // «12 0 R» es una referencia; «12 0» son dos números.
  #numeroOReferencia(): number | Referencia {
    const primero = this.leerNumero()
    if (!Number.isInteger(primero) || primero < 0) return primero
    const tras = this.pos
    this.saltarEspacios()
    if (esDigito(this.byte)) {
      const gen = this.leerNumero()
      this.saltarEspacios()
      if (Number.isInteger(gen) && !esRegular(this.#bytes[this.pos + 1]) && this.saltar(0x52)) return new Referencia(primero)
    }
    this.pos = tras
    return primero
  }

  leerNumero(): number {
    this.saltarEspacios()
    const inicio = this.pos
    const signo = this.saltar(0x2d) ? -1 : 1
    if (signo > 0) this.saltar(0x2b)
    let [valor, cifras, decimales] = [0, 0, -1]
    for (; ; this.pos++) {
      const b = this.byte
      if (esDigito(b)) {
        valor = valor * 10 + b - 0x30
        cifras++
        if (decimales >= 0) decimales++
      } else if (b === 0x2e && decimales < 0) decimales = 0
      else break
    }
    if (!cifras) throw new PdfIlegibleError(`esperaba un número en la posición ${inicio}`)
    if (cifras > CIFRAS_EXACTAS) return Number(this.#bytes.toString('latin1', inicio, this.pos))
    return (signo * valor) / 10 ** Math.max(decimales, 0)
  }

  /** El flujo que sigue a su diccionario; si /Length no cuadra, llega hasta `endstream`. */
  leerFlujo(dict: Diccionario, largo: number | undefined, num: number, gen: number): Flujo {
    this.exigirPalabra('stream')
    while (this.byte === 0x20 || this.byte === 0x09) this.pos++
    this.saltar(0x0d)
    this.saltar(0x0a)
    const inicio = this.pos
    const declarado = inicio + (largo ?? -1)
    this.pos = declarado >= inicio && declarado <= this.#bytes.length && this.#acabaEn(declarado) ? declarado : this.#buscarFin(inicio)
    const crudo = this.#bytes.subarray(inicio, this.pos)
    this.exigirPalabra('endstream')
    return new Flujo(dict, crudo, num, gen)
  }

  #acabaEn(pos: number): boolean {
    let p = pos
    while ([0x0d, 0x0a, 0x20, 0x09].includes(this.#bytes[p]!)) p++
    return this.#bytes.toString('latin1', p, p + 9) === 'endstream'
  }

  #buscarFin(inicio: number): number {
    let fin = this.#bytes.indexOf('endstream', inicio, 'latin1')
    if (fin < 0) throw new PdfIlegibleError(`un flujo que empieza en ${inicio} no tiene «endstream»`)
    if (fin > inicio && esSaltoDeLinea(this.#bytes[fin - 1]!)) fin--
    if (fin > inicio && this.#bytes[fin - 1] === 0x0d && this.#bytes[fin] === 0x0a) fin--
    return fin
  }
}
