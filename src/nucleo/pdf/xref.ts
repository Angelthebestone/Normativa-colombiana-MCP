/**
 * Tabla de referencias cruzadas (ISO 32000-1, §7.5.4 y §7.5.8): la clásica, los
 * flujos /XRef, las actualizaciones incrementales (/Prev, /XRefStm) y, si todo
 * eso está roto, la reconstrucción escaneando `N G obj` —que es lo que salva los
 * PDF que publican algunos portales.
 */
import { PdfIlegibleError } from './errores.ts'
import { aplicarFiltros } from './filtros/index.ts'
import { Lector } from './lexico.ts'
import { campo, diccionario, nombreDe, numeroDe, referencia, type PdfDiccionario, type PdfObjeto } from './tipos.ts'

export type EntradaXref =
  | { readonly clase: 'libre' }
  | { readonly clase: 'offset'; readonly offset: number; readonly gen: number }
  | { readonly clase: 'comprimido'; readonly flujo: number; readonly indice: number }

export type Xref = {
  readonly entradas: ReadonlyMap<number, EntradaXref>
  readonly trailer: PdfDiccionario
  readonly reconstruida: boolean
}

const MAXIMO_PREV = 64

export function leerXref(bytes: Uint8Array): Xref {
  const entradas = new Map<number, EntradaXref>()
  let trailer: PdfDiccionario | undefined
  const inicio = buscarStartxref(bytes)
  if (inicio !== undefined) {
    try {
      trailer = leerCadena(bytes, inicio, entradas)
    } catch {
      trailer = undefined
    }
  }
  if (!trailer) {
    const r = reconstruir(bytes)
    if (!r.trailer) throw new PdfIlegibleError('ni hay tabla de referencias legible ni se pudo reconstruir')
    return { entradas: r.entradas, trailer: r.trailer, reconstruida: true }
  }
  return { entradas, trailer, reconstruida: false }
}

function buscarStartxref(bytes: Uint8Array): number | undefined {
  const vista = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const i = vista.lastIndexOf('startxref', bytes.length, 'latin1')
  if (i < 0) return undefined
  const lector = new Lector(bytes, i + 'startxref'.length)
  try {
    return lector.leerNumero()
  } catch {
    return undefined
  }
}

// Las tablas se procesan de la más nueva a la más vieja: la primera entrada gana.
// Un salto entre flujos (un objeto que se movió en una actualización) se sigue por
// /Prev y, en los ficheros híbridos, por /XRefStm.
function leerCadena(bytes: Uint8Array, offset: number, entradas: Map<number, EntradaXref>): PdfDiccionario {
  let actual = offset
  let trailer: PdfDiccionario | undefined
  const visitados = new Set<number>()
  for (let vuelta = 0; vuelta < MAXIMO_PREV; vuelta++) {
    if (visitados.has(actual)) break
    visitados.add(actual)
    const lector = new Lector(bytes, actual)
    lector.saltarEspacios()
    const t = lector.mirarPalabra()
    const dict =
      t === 'xref' ? leerTablaClasica(lector, entradas) : leerFlujoXref(bytes, actual, entradas)
    if (!trailer) trailer = dict
    const xrefStm = numeroDe(campo(dict, 'XRefStm'))
    if (xrefStm !== undefined && !visitados.has(xrefStm)) {
      visitados.add(xrefStm)
      const extra = leerFlujoXref(bytes, xrefStm, entradas, true)
      if (trailer === dict) {
        const campos = new Map(dict.campos)
        for (const [k, v] of extra.campos) if (!campos.has(k)) campos.set(k, v)
        trailer = diccionario(campos)
      }
    }
    const prev = numeroDe(campo(dict, 'Prev'))
    if (prev === undefined || prev <= 0) break
    actual = prev
  }
  if (!trailer) throw new PdfIlegibleError('la tabla de referencias no tiene diccionario trailer')
  return trailer
}

// Se recorre de lo más nuevo a lo más viejo: la primera entrada gana. En un
// fichero híbrido, la tabla clásica marca libre lo que el flujo /XRef sí trae,
// y ese flujo se procesa después con `reemplazarLibres`.
function agregar(entradas: Map<number, EntradaXref>, num: number, entrada: EntradaXref, reemplazarLibres = false): void {
  const previa = entradas.get(num)
  if (previa === undefined || (reemplazarLibres && previa.clase === 'libre' && entrada.clase !== 'libre')) {
    entradas.set(num, entrada)
  }
}

function leerTablaClasica(lector: Lector, entradas: Map<number, EntradaXref>): PdfDiccionario {
  lector.exigirPalabra('xref')
  for (;;) {
    lector.saltarEspacios()
    if (lector.mirarPalabra() === 'trailer') {
      lector.exigirPalabra('trailer')
      const obj = lector.leerObjeto()
      if (obj.clase !== 'diccionario') throw new PdfIlegibleError('el trailer no es un diccionario')
      return obj
    }
    const inicio = lector.leerNumero()
    const cantidad = lector.leerNumero()
    if (!Number.isInteger(inicio) || !Number.isInteger(cantidad) || cantidad < 0 || cantidad > 1_000_000) {
      throw new PdfIlegibleError(`subsección de xref inválida en la posición ${lector.pos}`)
    }
    for (let i = 0; i < cantidad; i++) {
      const offset = lector.leerNumero()
      const gen = lector.leerNumero()
      const tipo = lector.leerPalabra()
      if (tipo === 'n') agregar(entradas, inicio + i, { clase: 'offset', offset, gen })
      else if (tipo === 'f') agregar(entradas, inicio + i, { clase: 'libre' })
      else throw new PdfIlegibleError(`tipo de entrada xref «${tipo}» en la posición ${lector.pos}`)
    }
  }
}

function leerFlujoXref(bytes: Uint8Array, offset: number, entradas: Map<number, EntradaXref>, reemplazarLibres = false): PdfDiccionario {
  const lector = new Lector(bytes, offset)
  const num = lector.leerNumero()
  const gen = lector.leerNumero()
  lector.exigirPalabra('obj')
  const obj = lector.leerObjeto()
  if (obj.clase !== 'diccionario') throw new PdfIlegibleError(`el xref en ${offset} no empieza con un diccionario`)
  const flujo = lector.leerFlujo(obj, largoDe(obj), num, gen)
  const filtros = filtrosDe(obj)
  const datos = aplicarFiltros(flujo.crudo, filtros.nombres, filtros.parms)
  procesarFlujoXref(datos, obj, entradas, reemplazarLibres)
  return obj
}

function largoDe(dict: PdfDiccionario): number | undefined {
  return numeroDe(campo(dict, 'Length'))
}

type Filtros = { readonly nombres: string[]; readonly parms: Array<PdfDiccionario | undefined> }

export function filtrosDe(dict: PdfDiccionario): Filtros {
  const f = campo(dict, 'Filter')
  const p = campo(dict, 'DecodeParms')
  const nombres =
    f === undefined
      ? []
      : f.clase === 'nombre'
        ? [f.valor]
        : f.clase === 'arreglo'
          ? f.items.flatMap((x) => (x.clase === 'nombre' ? [x.valor] : []))
          : []
  const parms =
    p === undefined
      ? []
      : p.clase === 'diccionario'
        ? [p]
        : p.clase === 'arreglo'
          ? p.items.map((x) => (x.clase === 'diccionario' ? x : undefined))
          : []
  return { nombres, parms }
}

/** `/W` da el ancho de cada campo; `/Index` las subsecciones (por defecto 0..Size). */
function procesarFlujoXref(datos: Uint8Array, dict: PdfDiccionario, entradas: Map<number, EntradaXref>, reemplazarLibres: boolean): void {
  const w = campo(dict, 'W')
  if (w?.clase !== 'arreglo') throw new PdfIlegibleError('el flujo xref no tiene /W')
  const anchos = w.items.map((x) => (x.clase === 'numero' ? x.valor : 0))
  const [w0 = 0, w1 = 0, w2 = 0] = anchos
  const fila = w0 + w1 + w2
  if (fila <= 0) throw new PdfIlegibleError('el flujo xref tiene /W en cero')
  const indice = campo(dict, 'Index')
  const pares: Array<[number, number]> = []
  if (indice?.clase === 'arreglo') {
    for (let i = 0; i + 1 < indice.items.length; i += 2) {
      const inicio = numeroDe(indice.items[i])
      const cantidad = numeroDe(indice.items[i + 1])
      if (inicio !== undefined && cantidad !== undefined) pares.push([inicio, cantidad])
    }
  }
  if (!pares.length) pares.push([0, numeroDe(campo(dict, 'Size')) ?? 0])
  let pos = 0
  for (const [inicio, cantidad] of pares) {
    for (let i = 0; i < cantidad; i++) {
      if (pos + fila > datos.length) return
      const tipo = w0 === 0 ? 1 : leerCampo(datos, pos, w0)
      const campo2 = leerCampo(datos, pos + w0, w1)
      const campo3 = leerCampo(datos, pos + w0 + w1, w2)
      pos += fila
      const num = inicio + i
      if (tipo === 0) agregar(entradas, num, { clase: 'libre' }, reemplazarLibres)
      else if (tipo === 1) agregar(entradas, num, { clase: 'offset', offset: campo2, gen: campo3 }, reemplazarLibres)
      else if (tipo === 2) agregar(entradas, num, { clase: 'comprimido', flujo: campo2, indice: campo3 }, reemplazarLibres)
    }
  }
}

function leerCampo(datos: Uint8Array, pos: number, ancho: number): number {
  let valor = 0
  for (let i = 0; i < ancho; i++) valor = valor * 256 + (datos[pos + i] ?? 0)
  return valor
}

/** Último recurso: cada `N G obj` del fichero, con la última aparición como la buena. */
export function reconstruir(bytes: Uint8Array): { entradas: Map<number, EntradaXref>; trailer: PdfDiccionario | undefined } {
  const entradas = new Map<number, EntradaXref>()
  const vista = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const texto = vista.toString('latin1')
  const re = /(?:^|[\r\n\s])(\d{1,10})\s+(\d{1,5})\s+obj\b/g
  const trailers: PdfDiccionario[] = []
  for (let m = re.exec(texto); m; m = re.exec(texto)) {
    const num = Number(m[1])
    const gen = Number(m[2])
    const inicio = m.index + m[0].length - 3 // posición de «obj»
    const offset = m.index + m[0].indexOf(m[1]!)
    entradas.set(num, { clase: 'offset', offset, gen })
    // Un `trailer` o un /XRef suelto puede traer /Root y /Encrypt.
    try {
      const lector = new Lector(bytes, inicio)
      lector.exigirPalabra('obj')
      const obj = lector.leerObjeto()
      if (obj.clase === 'diccionario' && (nombreDe(campo(obj, 'Type')) === 'XRef' || nombreDe(campo(obj, 'Type')) === 'Catalog')) {
        trailers.push(obj)
      }
    } catch {
      // Un objeto roto no invalida el resto del escaneo.
    }
  }
  for (const m of texto.matchAll(/(?:^|[\r\n\s])trailer\s*<</g)) {
    try {
      const lector = new Lector(bytes, (m.index ?? 0) + m[0].lastIndexOf('trailer') + 'trailer'.length)
      const obj = lector.leerObjeto()
      if (obj.clase === 'diccionario') trailers.push(obj)
    } catch {
      // Ídem.
    }
  }
  const campos = new Map<string, PdfObjeto>()
  // El último trailer del fichero es el más nuevo y sus campos ganan.
  for (const t of trailers) for (const [k, v] of t.campos) campos.set(k, v)
  // Si no quedó /Root, el catálogo escaneado lo da.
  if (!campos.has('Root')) {
    for (const [num] of entradas) {
      const gen = catalogoDe(bytes, entradas.get(num))
      if (gen !== undefined) {
        campos.set('Root', referencia(num, gen))
        break
      }
    }
  }
  return { entradas, trailer: campos.size ? { clase: 'diccionario', campos } : undefined }
}

function catalogoDe(bytes: Uint8Array, entrada: EntradaXref | undefined): number | undefined {
  if (entrada?.clase !== 'offset') return undefined
  try {
    const lector = new Lector(bytes, entrada.offset)
    lector.leerNumero()
    lector.leerNumero()
    lector.exigirPalabra('obj')
    const obj = lector.leerObjeto()
    if (obj.clase !== 'diccionario' || nombreDe(campo(obj, 'Type')) !== 'Catalog') return undefined
    // Devuelve la generación para formar la referencia.
    return entrada.gen
  } catch {
    return undefined
  }
}
