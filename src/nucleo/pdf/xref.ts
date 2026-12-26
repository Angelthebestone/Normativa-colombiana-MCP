import { PdfIlegibleError } from './errores.ts'
import { aplicarFiltros } from './filtros/index.ts'
import { Lector, vistaDe } from './lexico.ts'
import { arregloDe, dictDe, filtrosDe, numeroDe, Referencia, type Diccionario, type Objeto } from './tipos.ts'

/** Dónde está un objeto: su posición en el fichero, el flujo que lo contiene o `null` si está libre. */
export type Entrada = number | { readonly flujo: number } | null
type Entradas = Map<number, Entrada>
export type Xref = { readonly entradas: ReadonlyMap<number, Entrada>; readonly trailer: Diccionario }

const MAXIMO_PREV = 64
const MAXIMO_ENTRADAS = 1_000_000

/** La tabla de referencias del PDF o, si no se puede leer, la que sale de recorrerlo entero. */
export function leerXref(bytes: Uint8Array): Xref {
  try {
    const entradas: Entradas = new Map()
    const i = vistaDe(bytes).lastIndexOf('startxref')
    if (i >= 0) return { entradas, trailer: leerCadena(bytes, new Lector(bytes, i + 'startxref'.length).leerNumero(), entradas) }
  } catch {
    // Una tabla rota se reconstruye buscando los objetos.
  }
  const { entradas, trailer } = reconstruir(bytes)
  if (!trailer) throw new PdfIlegibleError('ni hay tabla de referencias legible ni se pudo reconstruir')
  return { entradas, trailer }
}

function leerCadena(bytes: Uint8Array, inicio: number, entradas: Entradas): Diccionario {
  let trailer: Diccionario | undefined
  const visitados = new Set<number>()
  for (let actual: number | undefined = inicio; actual !== undefined && !visitados.has(actual) && visitados.size < MAXIMO_PREV; ) {
    visitados.add(actual)
    const lector = new Lector(bytes, actual)
    let dict = lector.mirarPalabra() === 'xref' ? leerTabla(lector, entradas) : leerFlujoXref(bytes, entradas, { offset: actual })
    const hibrido = numeroDe(dict.get('XRefStm'))
    if (hibrido !== undefined && !visitados.has(hibrido)) {
      visitados.add(hibrido)
      dict = new Map([...leerFlujoXref(bytes, entradas, { offset: hibrido, sobreLibres: true }), ...dict])
    }
    trailer ??= dict
    const prev = numeroDe(dict.get('Prev'))
    actual = prev && prev > 0 ? prev : undefined
  }
  if (!trailer) throw new PdfIlegibleError('la tabla de referencias no tiene diccionario trailer')
  return trailer
}

// La primera entrada que se lee es la más nueva: las anteriores no la pisan.
function agregar(entradas: Entradas, num: number, { entrada, sobreLibres = false }: { readonly entrada: Entrada; readonly sobreLibres?: boolean }): void {
  const previa = entradas.get(num)
  if (previa === undefined || (sobreLibres && previa === null)) entradas.set(num, entrada)
}

function leerTabla(lector: Lector, entradas: Entradas): Diccionario {
  lector.exigirPalabra('xref')
  while (lector.mirarPalabra() !== 'trailer') {
    const [inicio, cantidad] = [lector.leerNumero(), lector.leerNumero()]
    if (!Number.isInteger(inicio) || !Number.isInteger(cantidad) || cantidad < 0 || cantidad > MAXIMO_ENTRADAS) {
      throw new PdfIlegibleError(`subsección de xref inválida en la posición ${lector.pos}`)
    }
    for (let i = 0; i < cantidad; i++) {
      const offset = lector.leerNumero()
      lector.leerNumero()
      const tipo = lector.leerPalabra()
      if (tipo !== 'n' && tipo !== 'f') throw new PdfIlegibleError(`tipo de entrada xref «${tipo}» en la posición ${lector.pos}`)
      agregar(entradas, inicio + i, { entrada: tipo === 'n' ? offset : null })
    }
  }
  lector.exigirPalabra('trailer')
  return exigirDict(lector.leerObjeto(), 'el trailer')
}

function exigirDict(o: Objeto, que: string): Diccionario {
  if (!(o instanceof Map)) throw new PdfIlegibleError(`${que} no es un diccionario`)
  return o
}

function leerFlujoXref(bytes: Uint8Array, entradas: Entradas, { offset, sobreLibres = false }: { readonly offset: number; readonly sobreLibres?: boolean }): Diccionario {
  const lector = new Lector(bytes, offset)
  const [num, gen] = [lector.leerNumero(), lector.leerNumero()]
  lector.exigirPalabra('obj')
  const dict = exigirDict(lector.leerObjeto(), `el xref en ${offset}`)
  const { nombres, parms } = filtrosDe(dict, (o) => o ?? null)
  const datos = aplicarFiltros(lector.leerFlujo(dict, numeroDe(dict.get('Length')), num, gen).crudo, nombres, parms)

  const [w0 = 0, w1 = 0, w2 = 0] = arregloDe(dict.get('W')).map((x) => numeroDe(x) ?? 0)
  const fila = w0 + w1 + w2
  if (fila <= 0) throw new PdfIlegibleError('el flujo xref no tiene /W o lo trae en cero')
  const entero = (pos: number, ancho: number): number => datos.subarray(pos, pos + ancho).reduce((v, b) => v * 256 + b, 0)
  const indice = arregloDe(dict.get('Index')).map((x) => numeroDe(x) ?? 0)
  const tramos = indice.length > 1 ? indice : [0, numeroDe(dict.get('Size')) ?? 0]
  let pos = 0
  for (let t = 0; t + 1 < tramos.length; t += 2) {
    for (let i = 0; i < tramos[t + 1]! && pos + fila <= datos.length; i++, pos += fila) {
      const tipo = w0 ? entero(pos, w0) : 1
      const valor = entero(pos + w0, w1)
      if (tipo <= 2) agregar(entradas, tramos[t]! + i, { entrada: tipo === 0 ? null : tipo === 1 ? valor : { flujo: valor }, sobreLibres })
    }
  }
  return dict
}

/** El diccionario que empieza en esa posición, si se deja leer. */
function dictEn(bytes: Uint8Array, pos: number): Diccionario | undefined {
  try {
    return dictDe(new Lector(bytes, pos).leerObjeto())
  } catch {
    return undefined // Un objeto roto no impide aprovechar los demás.
  }
}

/** Busca todos los «n g obj» del fichero y arma con ellos la tabla y el trailer. */
export function reconstruir(bytes: Uint8Array): { readonly entradas: ReadonlyMap<number, Entrada>; readonly trailer?: Diccionario } {
  const entradas: Entradas = new Map()
  const texto = vistaDe(bytes).toString('latin1')
  const campos = new Map<string, Objeto>()
  let catalogo: number | undefined
  for (const m of texto.matchAll(/(?<=^|\s)(\d{1,10})\s+\d{1,5}\s+obj\b/g)) {
    const num = Number(m[1])
    entradas.set(num, m.index)
    const dict = dictEn(bytes, m.index + m[0].length)
    const tipo = dict?.get('Type')
    if (tipo === 'Catalog') catalogo ??= num
    if (tipo === 'XRef' || tipo === 'Catalog') for (const [k, v] of dict!) campos.set(k, v)
  }
  for (const m of texto.matchAll(/(?<=^|\s)trailer(?=\s*<<)/g)) {
    for (const [k, v] of dictEn(bytes, m.index + 'trailer'.length) ?? []) campos.set(k, v)
  }
  if (!campos.has('Root') && catalogo !== undefined) campos.set('Root', new Referencia(catalogo))
  return { entradas, trailer: campos.size ? campos : undefined }
}
