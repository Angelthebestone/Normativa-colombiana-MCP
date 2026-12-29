import { CanarioError } from '../parse/errores.ts'
import { colapsarEspacios } from '../parse/texto.ts'
import { entradasZip, type Hoja, leerEntradaZip } from './xlsx.ts'

// Formato BIFF12 (.xlsb): registros «tipo, longitud, datos», con tipo y longitud en enteros de 7 bits.
const FILA = 0
const CELDA_PRIMERA = 1
const CELDA_ULTIMA = 11
const TEXTO_COMPARTIDO = 19
const CELDA = { rk: 2, booleano: 4, doble: 5, texto: 6, compartido: 7, formulaTexto: 8, formulaDoble: 9 } as const

function* registros(b: Buffer): Generator<readonly [tipo: number, datos: Buffer]> {
  let p = 0
  while (p < b.length) {
    let tipo = b[p++]!
    if (tipo & 0x80) tipo = (tipo & 0x7f) | ((b[p++]! & 0x7f) << 7)
    let largo = 0
    for (let i = 0; i < 4; i++) {
      const c = b[p++]!
      largo |= (c & 0x7f) << (7 * i)
      if (!(c & 0x80)) break
    }
    yield [tipo, b.subarray(p, p + largo)]
    p += largo
  }
}

const cadena = (d: Buffer, inicio: number): string => d.toString('utf16le', inicio + 4, inicio + 4 + d.readUInt32LE(inicio) * 2)

// El número comprimido RK: dos bits de bandera y el resto, un entero o la mitad alta de un doble.
function rk(v: number): number {
  let x = v >> 2
  if (!(v & 2)) {
    const b = Buffer.alloc(8)
    b.writeUInt32LE((v & 0xfffffffc) >>> 0, 4)
    x = b.readDoubleLE(0)
  }
  return v & 1 ? x / 100 : x
}

function valorDe(tipo: number, d: Buffer, compartidos: ReadonlyArray<string>): string {
  if (tipo === CELDA.compartido) return compartidos[d.readUInt32LE(8)] ?? ''
  if (tipo === CELDA.rk) return String(rk(d.readInt32LE(8)))
  if (tipo === CELDA.doble || tipo === CELDA.formulaDoble) return String(d.readDoubleLE(8))
  if (tipo === CELDA.texto || tipo === CELDA.formulaTexto) return cadena(d, 8)
  return ''
}

function filasDeHoja(b: Buffer, compartidos: ReadonlyArray<string>): Hoja {
  const filas: string[][] = []
  for (const [tipo, d] of registros(b)) {
    if (tipo === FILA) filas.push([])
    else if (tipo >= CELDA_PRIMERA && tipo <= CELDA_ULTIMA && filas.length) {
      const texto = colapsarEspacios(valorDe(tipo, d, compartidos))
      if (texto) filas.at(-1)![d.readUInt32LE(0)] = texto
    }
  }
  return filas.map((f) => Array.from(f, (c) => c ?? ''))
}

/** Las filas de la primera hoja de un .xlsb, cada celda en la posición de su columna. */
export async function primeraHojaXlsb(datos: Buffer, que: string): Promise<Hoja> {
  try {
    const entradas = entradasZip(datos)
    const bytes = (nombre: string): Promise<Buffer> => leerEntradaZip(datos, entradas.get(nombre)!)
    const compartidos: string[] = []
    if (entradas.has('xl/sharedStrings.bin')) {
      for (const [tipo, d] of registros(await bytes('xl/sharedStrings.bin'))) if (tipo === TEXTO_COMPARTIDO) compartidos.push(cadena(d, 1))
    }
    return filasDeHoja(await bytes('xl/worksheets/sheet1.bin'), compartidos)
  } catch (e) {
    throw new CanarioError(`${que} no se pudo leer como .xlsb: ${(e as Error).message}`)
  }
}
