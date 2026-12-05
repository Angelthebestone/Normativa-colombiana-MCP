/**
 * /CCITTFaxDecode del grupo 4 (K < 0) y del grupo 3 en modo 1D (K = 0): el
 * formato de los escaneos del Estado (medido el 2026-12-04: 8 de 8 páginas
 * escaneadas del corpus son G4 de un Fujitsu fi-6000NS).
 *
 * Sin dependencias: mismas tablas de la UIT-T que usa cualquier fax. K > 0
 * (grupo 3 mixto) no aparece en el corpus y se rechaza con un error que lo dice.
 */
import { ImagenNoSoportadaError, PdfIlegibleError } from '../errores.ts'
import { BLANCAS_RELLENO, BLANCAS_TERMINACION, EXTENDIDAS, NEGRAS_RELLENO, NEGRAS_TERMINACION, type CodigoCarrera } from './ccitt_tablas.ts'
import { errorDeTope, TOPE_DESCOMPRIDO } from './limites.ts'

/** Cuántos cambios de color más que píxeles se toleran antes de declarar el flujo roto. */
const CAMBIOS_EXTRA = 16

type OpcionesCcitt = {
  readonly k: number
  readonly columnas: number
  readonly filas: number
  readonly negroEs1: boolean
  readonly alinearBytes: boolean
}

export type MapaBits = {
  readonly datos: Uint8Array
  readonly ancho: number
  readonly alto: number
  readonly porFila: number
}

class Bits {
  private pos = 0
  private readonly datos: Uint8Array
  constructor(datos: Uint8Array) {
    this.datos = datos
  }
  bit(): number {
    const byte = this.datos[this.pos >> 3]
    if (byte === undefined) return -1
    const valor = (byte >> (7 - (this.pos & 7))) & 1
    this.pos++
    return valor
  }
  get agotado(): boolean {
    return this.pos >= this.datos.length * 8
  }
  alinear(): void {
    this.pos = (this.pos + 7) & ~7
  }
}

const mapa = (terminacion: ReadonlyArray<CodigoCarrera>, relleno: ReadonlyArray<CodigoCarrera>): Map<number, number> => {
  const m = new Map<number, number>()
  for (const c of [...terminacion, ...relleno, ...EXTENDIDAS]) m.set((c.longitud << 16) | c.codigo, c.carrera)
  return m
}

const BLANCAS = mapa(BLANCAS_TERMINACION, BLANCAS_RELLENO)
const NEGRAS = mapa(NEGRAS_TERMINACION, NEGRAS_RELLENO)

/** Una carrera completa: rellenos (≥64) seguidos de la terminación. */
function carrera(bits: Bits, negra: boolean): number {
  const tabla = negra ? NEGRAS : BLANCAS
  let total = 0
  for (;;) {
    let codigo = 0
    let valor: number | undefined
    for (let longitud = 1; longitud <= 13; longitud++) {
      const b = bits.bit()
      if (b < 0) throw new PdfIlegibleError('CCITTFaxDecode: el flujo termina dentro de una carrera')
      codigo = (codigo << 1) | b
      valor = tabla.get((longitud << 16) | codigo)
      if (valor !== undefined) break
    }
    if (valor === undefined) throw new PdfIlegibleError('CCITTFaxDecode: carrera sin código en las tablas T.4')
    total += valor
    if (valor < 64) return total
  }
}

/** Los bits de una fila, con 1 = blanco (convención de PDF: 0 negro, 1 blanco). */
function pintarFila(destino: Uint8Array, cambios: ReadonlyArray<number>, columnas: number): void {
  let x = 0
  let blanco = true
  for (const cambio of cambios) {
    const fin = Math.min(Math.max(cambio, x), columnas)
    if (blanco) {
      for (let i = x; i < fin; i++) destino[i >> 3] = (destino[i >> 3] ?? 0) | (0x80 >> (i & 7))
    }
    x = fin
    blanco = !blanco
  }
  if (blanco) {
    for (let i = x; i < columnas; i++) destino[i >> 3] = (destino[i >> 3] ?? 0) | (0x80 >> (i & 7))
  }
}

const primeroMayorOIgual = (cambios: ReadonlyArray<number>, x: number): number => {
  let bajo = 0
  let alto = cambios.length
  while (bajo < alto) {
    const medio = (bajo + alto) >> 1
    if ((cambios[medio] ?? 0) < x) bajo = medio + 1
    else alto = medio
  }
  return bajo
}

type Modo = { readonly tipo: 'pasar' } | { readonly tipo: 'horizontal' } | { readonly tipo: 'vertical'; readonly d: number } | { readonly tipo: 'fin' }

const VERTICALES: ReadonlyMap<string, number> = new Map([
  ['1', 0], ['011', 1], ['010', -1], ['000011', 2], ['000010', -2], ['0000011', 3], ['0000010', -3],
])

function leerModo(bits: Bits): Modo {
  let codigo = ''
  // El código más largo es 0000001 (extensión) / EOL; se corta en 7 bits salvo el relleno de EOL.
  for (let i = 0; i < 7; i++) {
    const b = bits.bit()
    if (b < 0) return { tipo: 'fin' }
    codigo += b
    const d = VERTICALES.get(codigo)
    if (d !== undefined) return { tipo: 'vertical', d }
    if (codigo === '001') return { tipo: 'horizontal' }
    if (codigo === '0001') return { tipo: 'pasar' }
    if (codigo === '0000001') throw new ImagenNoSoportadaError('CCITTFaxDecode en modo de extensión (no se ha visto en el corpus)')
  }
  throw new PdfIlegibleError(`CCITTFaxDecode: modo 2D desconocido (${codigo})`)
}

/**
 * Una línea 2D con la línea anterior como referencia. `a0` es la posición de la
 * última cambiantes (la primera píxel de la línea está en a0+1); las posiciones
 * de la referencia se buscan *a la derecha* de a0, como manda la T.6. Así una
 * cambiantes repetida (carrera de longitud 0) no deja la línea parada.
 */
function linea2D(bits: Bits, referencia: ReadonlyArray<number>, columnas: number): number[] {
  const cambios: number[] = []
  let a0 = -1
  let color = 0 // 0 blanco, 1 negro
  let pegados = 0
  while (a0 < columnas) {
    const modo = leerModo(bits)
    if (modo.tipo === 'fin') {
      if (a0 < 0) return cambios
      throw new PdfIlegibleError('CCITTFaxDecode: el flujo termina a mitad de una fila')
    }
    const i = primeroMayorOIgual(referencia, a0 + 1)
    // La color de una cambiantes es la del píxel que empieza en ella: par = negro.
    const indice = (i % 2 === 0 ? 1 : 0) === color ? i + 1 : i
    const b1 = referencia[indice] ?? columnas
    const desde = a0 < 0 ? 0 : a0
    if (modo.tipo === 'pasar') {
      const b2 = referencia[indice + 1] ?? columnas
      // La T.6 solo avanza: una `pasar` que deja a0 detrás de donde estaba es un flujo dañado, y además
      // desordenaría la referencia de la fila siguiente, que se busca por bisección. Con a0 no decreciente,
      // cada fila termina: o avanza (≤ columnas) o suma a `pegados` (≤ 8).
      if (b2 < a0) throw new PdfIlegibleError('CCITTFaxDecode: la línea retrocede (flujo dañado)')
      if (b2 <= a0) pegados++
      else pegados = 0
      a0 = b2
    } else if (modo.tipo === 'horizontal') {
      const a1 = Math.min(desde + carrera(bits, color === 1), columnas)
      const a2 = Math.min(a1 + carrera(bits, color === 0), columnas)
      cambios.push(a1, a2)
      if (a2 <= a0) pegados++
      else pegados = 0
      a0 = a2
    } else {
      const a1 = Math.min(Math.max(b1 + modo.d, 0), columnas)
      if (a1 < a0) throw new PdfIlegibleError('CCITTFaxDecode: la línea retrocede (flujo dañado)')
      cambios.push(a1)
      if (a1 <= a0) pegados++
      else pegados = 0
      a0 = a1
      color = 1 - color
    }
    // Un flujo corrupto que no avanza no puede colgar el servidor, y una línea
    // no puede cambiar de color más veces que píxeles tiene: el contador de
    // cambios acota también las regresiones que reinician `pegados`.
    if (pegados > 8) throw new PdfIlegibleError('CCITTFaxDecode: la línea no avanza (flujo dañado)')
    if (cambios.length > columnas + CAMBIOS_EXTRA) {
      throw new PdfIlegibleError('CCITTFaxDecode: la línea cambia más veces que píxeles (flujo dañado)')
    }
  }
  return cambios
}

function linea1D(bits: Bits, columnas: number): number[] {
  const cambios: number[] = []
  let x = 0
  let negra = false
  let pegados = 0
  while (x < columnas) {
    const carreraLeida = carrera(bits, negra)
    if (carreraLeida === 0) {
      // Las carreras de 0 son legales al principio de la línea (y solo ahí útilmente).
      if (++pegados > 4) throw new PdfIlegibleError('CCITTFaxDecode: la línea no avanza (flujo dañado)')
    } else {
      pegados = 0
    }
    x = Math.min(x + carreraLeida, columnas)
    cambios.push(x)
    if (cambios.length > columnas + CAMBIOS_EXTRA) {
      throw new PdfIlegibleError('CCITTFaxDecode: la línea cambia más veces que píxeles (flujo dañado)')
    }
    negra = !negra
  }
  return cambios
}

export function decodificarCcitt(datos: Uint8Array, o: OpcionesCcitt): MapaBits {
  if (o.k > 0) {
    throw new ImagenNoSoportadaError(`CCITTFaxDecode con K=${o.k} (grupo 3 mixto)`)
  }
  const columnas = Math.max(1, Math.trunc(o.columnas))
  const porFila = Math.ceil(columnas / 8)
  const filas = Math.max(0, Math.trunc(o.filas))
  if (!filas) throw new PdfIlegibleError('CCITTFaxDecode sin /Rows: no se sabe cuántas filas tiene la imagen')
  // /Columns y /Rows vienen del PDF y hasta ahora se reservaba lo que pidieran:
  // 10.000 × 1.000.000 son 1,25 TB. El tope se comprueba antes de reservar.
  if (!Number.isFinite(porFila * filas) || porFila * filas > TOPE_DESCOMPRIDO) {
    throw errorDeTope(`CCITTFaxDecode (${columnas} columnas × ${filas} filas)`)
  }
  const salida = new Uint8Array(porFila * filas)
  const bits = new Bits(datos)
  let anteriores: number[] = []
  for (let y = 0; y < filas; y++) {
    if (o.alinearBytes) bits.alinear()
    const cambios = o.k < 0 ? linea2D(bits, anteriores, columnas) : linea1D(bits, columnas)
    pintarFila(salida.subarray(y * porFila, (y + 1) * porFila), cambios, columnas)
    anteriores = cambios
    // Sin bits, las filas que faltan son blancas: rellenarlas de una vez y no
    // recorrer /Rows (que el PDF puede declarar enorme) pintando vacío.
    if (bits.agotado && y + 1 < filas) {
      salida.fill(0xff, (y + 1) * porFila)
      break
    }
  }
  if (o.negroEs1) for (let i = 0; i < salida.length; i++) salida[i] = (salida[i] ?? 0) ^ 0xff
  // Los bits sobrantes del último byte de cada fila no son píxeles: se apagan.
  if (columnas % 8 !== 0) {
    const mascara = (0xff << (8 - (columnas % 8))) & 0xff
    for (let y = 0; y < filas; y++) {
      const i = y * porFila + porFila - 1
      salida[i] = (salida[i] ?? 0) & mascara
    }
  }
  return { datos: salida, ancho: columnas, alto: filas, porFila }
}
