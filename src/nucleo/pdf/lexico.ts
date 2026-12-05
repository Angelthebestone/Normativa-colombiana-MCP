/**
 * Léxico de PDF (ISO 32000-1, §7.2 y §7.3): convierte bytes en los objetos de
 * `tipos.ts`. Es la única parte que conoce la sintaxis; quien lo usa ya no
 * interpreta bytes.
 */
import { PdfIlegibleError } from './errores.ts'
import {
  leerCadenaHex as leerCadenaHexCruda,
  leerCadenaLiteral as leerCadenaLiteralCruda,
  leerNombre as leerNombreCrudo,
} from './lexico_cadenas.ts'
import {
  NULO,
  arreglo,
  cadena,
  diccionario,
  numero,
  referencia,
  type PdfDiccionario,
  type PdfFlujo,
  type PdfNombre,
  type PdfObjeto,
} from './tipos.ts'

type DescifrarCadena = (bytes: Uint8Array) => Uint8Array

/**
 * Niveles de arreglo o diccionario que se aceptan. Un PDF real no pasa de
 * 64, y 128 deja sitio sin que la pila del proceso se desborde: sin tope,
 * 15.000 corchetes anidados lanzan `RangeError` en vez de un error del lector.
 */
const PROFUNDIDAD_MAXIMA = 128

const esBlanco = (b: number): boolean => b === 0x20 || b === 0x0a || b === 0x0d || b === 0x09 || b === 0x0c || b === 0x00
const esDelimitador = (b: number): boolean =>
  b === 0x28 || b === 0x29 || b === 0x3c || b === 0x3e || b === 0x5b || b === 0x5d || b === 0x7b || b === 0x7d || b === 0x2f || b === 0x25
const esRegular = (b: number): boolean => b >= 0 && !esBlanco(b) && !esDelimitador(b)
const esDigito = (b: number): boolean => b >= 0x30 && b <= 0x39

export class Lector {
  readonly bytes: Uint8Array
  pos: number
  private readonly descifrar: DescifrarCadena | undefined
  private readonly vista: Buffer

  constructor(bytes: Uint8Array, pos = 0, descifrar?: DescifrarCadena) {
    this.bytes = bytes
    this.pos = pos
    this.descifrar = descifrar
    this.vista = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }

  get byte(): number {
    return this.pos < this.bytes.length ? (this.bytes[this.pos] ?? -1) : -1
  }

  byteEn(i: number): number {
    return i >= 0 && i < this.bytes.length ? (this.bytes[i] ?? -1) : -1
  }

  /** Espacios y comentarios: `%` hasta el fin de línea. */
  saltarEspacios(): void {
    for (;;) {
      const b = this.byte
      if (esBlanco(b)) {
        this.pos++
        continue
      }
      if (b !== 0x25) return
      while (this.pos < this.bytes.length && this.byte !== 0x0a && this.byte !== 0x0d && this.byte !== 0x0c) this.pos++
    }
  }

  /** Palabra regular (operador o palabra clave) sin consumirla. */
  mirarPalabra(): string {
    const inicio = this.pos
    this.saltarEspacios()
    const p = this.pos
    this.pos = inicio
    return this.palabraEn(p)
  }

  private palabraEn(pos: number): string {
    let fin = pos
    while (fin < this.bytes.length && esRegular(this.bytes[fin] ?? -1)) fin++
    return this.vista.toString('latin1', pos, fin)
  }

  leerPalabra(): string {
    this.saltarEspacios()
    const palabra = this.palabraEn(this.pos)
    this.pos += palabra.length
    return palabra
  }

  /** Consume la palabra esperada o falla diciendo qué halló. */
  exigirPalabra(esperada: string): void {
    const hallada = this.leerPalabra()
    if (hallada !== esperada) {
      throw new PdfIlegibleError(`esperaba «${esperada}» en la posición ${this.pos} y hallé «${hallada || '(nada)'}»`)
    }
  }

  leerObjeto(permitirReferencias = true, profundidad = 0): PdfObjeto {
    if (profundidad > PROFUNDIDAD_MAXIMA) {
      throw new PdfIlegibleError(`el objeto anida más de ${PROFUNDIDAD_MAXIMA} niveles en la posición ${this.pos}`)
    }
    this.saltarEspacios()
    const b = this.byte
    if (b < 0) throw new PdfIlegibleError(`el fichero termina en la posición ${this.pos} y faltaba un objeto`)
    if (b === 0x2f) return this.leerNombre()
    if (b === 0x28) return cadena(this.descifrarBytes(this.leerCadenaLiteral()))
    if (b === 0x5b) return this.leerArreglo(permitirReferencias, profundidad)
    if (b === 0x3c) {
      if (this.byteEn(this.pos + 1) === 0x3c) return this.leerDiccionario(permitirReferencias, profundidad)
      return cadena(this.descifrarBytes(this.leerCadenaHex()))
    }
    if (esDigito(b) || b === 0x2b || b === 0x2d || b === 0x2e) return this.leerNumeroOReferencia(permitirReferencias)
    const palabra = this.leerPalabra()
    switch (palabra) {
      case 'true':
        return { clase: 'booleano', valor: true }
      case 'false':
        return { clase: 'booleano', valor: false }
      case 'null':
        return NULO
      default:
        throw new PdfIlegibleError(`esperaba un objeto en la posición ${this.pos} y hallé «${palabra}»`)
    }
  }

  private descifrarBytes(bytes: Uint8Array): Uint8Array {
    return this.descifrar ? this.descifrar(bytes) : bytes
  }

  leerNombre(): PdfNombre {
    const r = leerNombreCrudo(this.bytes, this.pos)
    this.pos = r.fin
    return { clase: 'nombre', valor: r.nombre }
  }

  leerCadenaLiteral(): Uint8Array {
    const r = leerCadenaLiteralCruda(this.bytes, this.pos)
    this.pos = r.fin
    return r.bytes
  }

  leerCadenaHex(): Uint8Array {
    const r = leerCadenaHexCruda(this.bytes, this.pos)
    this.pos = r.fin
    return r.bytes
  }

  private leerArreglo(permitirReferencias: boolean, profundidad: number): PdfObjeto {
    this.pos++
    const items: PdfObjeto[] = []
    for (;;) {
      this.saltarEspacios()
      if (this.byte < 0) throw new PdfIlegibleError('un arreglo no se cierra antes del final del fichero')
      if (this.byte === 0x5d) {
        this.pos++
        return arreglo(items)
      }
      items.push(this.leerObjeto(permitirReferencias, profundidad + 1))
    }
  }

  private leerDiccionario(permitirReferencias: boolean, profundidad: number): PdfDiccionario {
    this.pos += 2
    const campos = new Map<string, PdfObjeto>()
    for (;;) {
      this.saltarEspacios()
      if (this.byte < 0) throw new PdfIlegibleError('un diccionario no se cierra antes del final del fichero')
      if (this.byte === 0x3e && this.byteEn(this.pos + 1) === 0x3e) {
        this.pos += 2
        return diccionario(campos)
      }
      if (this.byte !== 0x2f) throw new PdfIlegibleError(`esperaba una clave de diccionario en la posición ${this.pos}`)
      campos.set(this.leerNombre().valor, this.leerObjeto(permitirReferencias, profundidad + 1))
    }
  }

  private leerNumeroOReferencia(permitirReferencias: boolean): PdfObjeto {
    const primero = this.leerNumero()
    if (!permitirReferencias || !Number.isInteger(primero) || primero < 0) return numero(primero)
    const tras = this.pos
    this.saltarEspacios()
    if (!esDigito(this.byte)) {
      this.pos = tras
      return numero(primero)
    }
    const gen = this.leerNumero()
    this.saltarEspacios()
    const esR = this.byte === 0x52 && !esRegular(this.byteEn(this.pos + 1))
    if (esR && Number.isInteger(gen) && gen >= 0) {
      this.pos++
      return referencia(primero, gen)
    }
    this.pos = tras
    return numero(primero)
  }

  leerNumero(): number {
    this.saltarEspacios()
    const inicio = this.pos
    if (this.byte === 0x2b || this.byte === 0x2d) this.pos++
    let digitos = 0
    while (esDigito(this.byte)) {
      this.pos++
      digitos++
    }
    if (this.byte === 0x2e) {
      this.pos++
      while (esDigito(this.byte)) {
        this.pos++
        digitos++
      }
    }
    if (!digitos) throw new PdfIlegibleError(`esperaba un número en la posición ${inicio}`)
    return Number(this.vista.toString('latin1', inicio, this.pos))
  }

  /**
   * Flujo tras un diccionario. `largo` viene resuelto por el documento (puede
   * ser una referencia); si no cuadra con `endstream` se busca el marcador, que
   * es lo que hacen los lectores con los PDF mal formados que publican portales.
   */
  leerFlujo(dict: PdfDiccionario, largo: number | undefined, num: number, gen: number): PdfFlujo {
    this.exigirPalabra('stream')
    // Una sola marca de fin de línea tras «stream» (§7.3.8.1); algunos productores añaden espacios.
    while (this.byte === 0x20 || this.byte === 0x09) this.pos++
    if (this.byte === 0x0d) this.pos++
    if (this.byte === 0x0a) this.pos++
    const inicio = this.pos
    let fin = largo !== undefined && largo >= 0 && inicio + largo <= this.bytes.length ? inicio + largo : -1
    if (fin < 0 || !this.esFinDeFlujo(fin)) fin = this.buscarFinDeFlujo(inicio)
    const crudo = this.bytes.subarray(inicio, fin)
    this.pos = fin
    this.exigirPalabra('endstream')
    return { clase: 'flujo', dict, crudo, num, gen }
  }

  private esFinDeFlujo(pos: number): boolean {
    let p = pos
    while (p < this.bytes.length && (this.bytes[p] === 0x0d || this.bytes[p] === 0x0a || this.bytes[p] === 0x20 || this.bytes[p] === 0x09)) p++
    return this.vista.toString('latin1', p, p + 9) === 'endstream'
  }

  private buscarFinDeFlujo(inicio: number): number {
    const i = this.vista.indexOf('endstream', inicio, 'latin1')
    if (i < 0) throw new PdfIlegibleError(`un flujo que empieza en ${inicio} no tiene «endstream»`)
    let fin = i
    // El fin de línea anterior al marcador no es contenido (ISO 32000-1, §7.3.8.1).
    if (fin > inicio && (this.bytes[fin - 1] === 0x0a || this.bytes[fin - 1] === 0x0d)) fin--
    if (fin > inicio && this.bytes[fin - 1] === 0x0d && this.bytes[fin] === 0x0a) fin--
    return fin
  }
}
