import { createCipheriv, createDecipheriv, createHash } from 'node:crypto'
import { PdfIlegibleError, PdfProtegidoError, arregloDe, bytesDe, type Diccionario, dictDe, filtrosDe, Flujo, nombreDe, numeroDe, type Objeto, Referencia } from './tipos.ts'
import { aplicarFiltros } from './filtros.ts'
import { Lector, vistaDe } from './lexico.ts'

type Cifrado = {
  descifrarCadena(bytes: Uint8Array, num: number, gen: number): Uint8Array
  descifrarFlujo(bytes: Uint8Array, num: number, gen: number, esMetadatos: boolean): Uint8Array
}

type Metodo = 'rc4' | 'aes128' | 'aes256' | 'ninguno'

const BLOQUE = 16
const METODOS: Readonly<Record<string, Metodo>> = { AESV2: 'aes128', AESV3: 'aes256', None: 'ninguno' }
const HASHES = ['sha256', 'sha384', 'sha512'] as const
const RELLENO = Buffer.from('28bf4e5e4e758a4164004e56fffa01082e2e00b6d0683e802f0ca9fe6453697a', 'hex')
const VACIA = Buffer.alloc(0)

const resumen = (algoritmo: string, ...partes: ReadonlyArray<Uint8Array>): Buffer => createHash(algoritmo).update(Buffer.concat(partes)).digest()

function rc4(clave: Uint8Array, datos: Uint8Array): Buffer {
  const s = Uint8Array.from({ length: 256 }, (_, i) => i)
  const cambiar = (i: number, j: number): void => void ([s[i], s[j]] = [s[j]!, s[i]!])
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + s[i]! + clave[i % clave.length]!) & 0xff
    cambiar(i, j)
  }
  let [i, j] = [0, 0]
  return Buffer.from(
    datos.map((b) => {
      i = (i + 1) & 0xff
      j = (j + s[i]!) & 0xff
      cambiar(i, j)
      return b ^ s[(s[i]! + s[j]!) & 0xff]!
    }),
  )
}

function aes(clave: Uint8Array, iv: Uint8Array, datos: Uint8Array): Buffer {
  const d = createDecipheriv(clave.length === 32 ? 'aes-256-cbc' : 'aes-128-cbc', clave, iv).setAutoPadding(false)
  return Buffer.concat([d.update(datos), d.final()])
}

// El vector inicial son los primeros 16 bytes; un relleno mal puesto se deja como está.
function aesConIv(clave: Uint8Array, datos: Uint8Array): Uint8Array {
  const util = datos.length - (datos.length % BLOQUE)
  if (util <= BLOQUE) return VACIA
  const claro = aes(clave, datos.subarray(0, BLOQUE), datos.subarray(BLOQUE, util))
  const relleno = claro.at(-1)!
  const valido = relleno >= 1 && relleno <= BLOQUE && claro.subarray(-relleno).every((b) => b === relleno)
  return valido ? claro.subarray(0, -relleno) : claro
}

type Datos = { readonly o: Uint8Array; readonly u: Uint8Array; readonly id: Uint8Array; readonly r: number; readonly permisos: number; readonly largo: number; readonly cifraMetadatos: boolean }

/** La clave de las revisiones 2 a 4 con la contraseña de usuario vacía. */
function claveRc4({ o, u, id, r, permisos, largo, cifraMetadatos }: Datos): Buffer {
  const p = Buffer.alloc(4)
  p.writeInt32LE(permisos | 0)
  let clave = resumen('md5', RELLENO, o, p, id, r >= 4 && !cifraMetadatos ? Buffer.alloc(4, 0xff) : VACIA).subarray(0, largo)
  if (r >= 3) for (let i = 0; i < 50; i++) clave = resumen('md5', clave).subarray(0, largo)
  let prueba = rc4(clave, r === 2 ? RELLENO : resumen('md5', RELLENO, id))
  if (r >= 3) for (let i = 1; i <= 19; i++) prueba = rc4(clave.map((b) => b ^ i), prueba)
  if (!prueba.equals(u.subarray(0, prueba.length))) throw new PdfProtegidoError()
  return clave
}

function resumenR56(sal: Uint8Array, r: number): Buffer {
  let k = resumen('sha256', sal)
  if (r === 5) return k
  for (let ronda = 0, ultimo = 0; ronda < 64 || ultimo > ronda - 32; ronda++) {
    const cifrador = createCipheriv('aes-128-cbc', k.subarray(0, 16), k.subarray(16, 32)).setAutoPadding(false)
    const e = Buffer.concat([cifrador.update(Buffer.concat(Array<Buffer>(64).fill(k))), cifrador.final()])
    k = resumen(HASHES[e.subarray(0, 16).reduce((a, b) => a + b, 0) % 3]!, e)
    ultimo = e.at(-1)!
  }
  return k.subarray(0, 32)
}

/** La clave AES-256 de las revisiones 5 y 6 con la contraseña de usuario vacía. */
function claveAes256(u: Uint8Array, ue: Uint8Array | undefined, r: number): Buffer {
  if (!ue || ue.length < 32) throw new PdfIlegibleError('el cifrado AES-256 no trae /UE')
  if (u.length < 48) throw new PdfIlegibleError('el cifrado AES-256 trae /U más corta de 48 bytes')
  if (!resumenR56(u.subarray(32, 40), r).equals(u.subarray(0, 32))) throw new PdfProtegidoError()
  return aes(resumenR56(u.subarray(40, 48), r), Buffer.alloc(BLOQUE), ue.subarray(0, 32))
}

function clavePorObjeto(clave: Uint8Array, num: number, gen: number, metodo: Metodo): Buffer {
  const objeto = Buffer.alloc(5)
  objeto.writeUIntLE(num & 0xffffff, 0, 3)
  objeto.writeUIntLE(gen & 0xffff, 3, 2)
  return resumen('md5', clave, objeto, metodo === 'aes128' ? Buffer.from('sAlT') : VACIA).subarray(0, Math.min(clave.length + 5, 16))
}

/** El cifrado estándar de un PDF que abre sin contraseña; si pide una, lanza `PdfProtegidoError`. */
function cargarCifrado(enc: Diccionario, id: Uint8Array | undefined, resolver: (obj: Objeto | undefined) => Objeto): Cifrado {
  const numero = (clave: string, defecto: number): number => numeroDe(resolver(enc.get(clave))) ?? defecto
  const bytes = (clave: string): Uint8Array | undefined => bytesDe(resolver(enc.get(clave)))
  const filtro = nombreDe(enc.get('Filter')) ?? 'Standard'
  if (filtro !== 'Standard') throw new PdfIlegibleError(`el PDF usa el cifrado /${filtro}, que no es el estándar`)
  const v = numero('V', 0)
  if (![1, 2, 4, 5].includes(v)) throw new PdfIlegibleError(`el diccionario /Encrypt declara V=${v}, que no está soportado`)
  const r = numero('R', v >= 4 ? 4 : 3)
  const [o, u] = [bytes('O'), bytes('U')]
  if (!o || !u || !id) throw new PdfIlegibleError('el diccionario /Encrypt no trae /O, /U o /ID')
  const bits = numero('Length', 128)
  const largo = r === 2 ? 5 : Math.max(5, Math.min(16, bits < 40 ? bits : Math.trunc(bits / 8)))
  const cifraMetadatos = enc.get('EncryptMetadata') !== false
  const clave = r >= 5 ? claveAes256(u, bytes('UE'), r) : claveRc4({ o, u, id, r, permisos: numero('P', 0), largo, cifraMetadatos })

  const metodoDe = (uso: 'StmF' | 'StrF'): Metodo => {
    if (v < 4) return 'rc4'
    const cripto = dictDe(resolver(dictDe(resolver(enc.get('CF')))?.get(nombreDe(enc.get(uso)) ?? 'Identity')))
    return cripto ? (METODOS[nombreDe(cripto.get('CFM')) ?? ''] ?? 'rc4') : 'ninguno'
  }
  const [deFlujos, deCadenas] = [metodoDe('StmF'), metodoDe('StrF')]
  const descifrar = (datos: Uint8Array, num: number, gen: number, metodo: Metodo): Uint8Array => {
    if (metodo === 'ninguno') return datos
    if (metodo === 'aes256') return aesConIv(clave, datos)
    return (metodo === 'rc4' ? rc4 : aesConIv)(clavePorObjeto(clave, num, gen, metodo), datos)
  }
  return {
    descifrarCadena: (datos, num, gen) => descifrar(datos, num, gen, deCadenas),
    descifrarFlujo: (datos, num, gen, esMetadatos) => (esMetadatos && !cifraMetadatos ? datos : descifrar(datos, num, gen, deFlujos)),
  }
}

/** Dónde está un objeto: su posición en el fichero, el flujo que lo contiene o `null` si está libre. */
export type Entrada = number | { readonly flujo: number } | null
type Entradas = Map<number, Entrada>
type Xref = { readonly entradas: ReadonlyMap<number, Entrada>; readonly trailer: Diccionario }

const MAXIMO_PREV = 64
const MAXIMO_ENTRADAS = 1_000_000

/** La tabla de referencias del PDF o, si no se puede leer, la que sale de recorrerlo entero. */
function leerXref(bytes: Uint8Array): Xref {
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
function reconstruir(bytes: Uint8Array): { readonly entradas: ReadonlyMap<number, Entrada>; readonly trailer?: Diccionario } {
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

type Caja = readonly [number, number, number, number]
export type PaginaPdf = { readonly num: number; readonly dict: Diccionario; readonly recursos: Diccionario | undefined; readonly caja: Caja }

const CARTA: Caja = [0, 0, 612, 792]
const MAXIMO_NIVELES = 64
const MAXIMO_PAGINAS = 100_000

function cajaDe(nodo: Diccionario): Caja | undefined {
  const [a, b, c, d] = arregloDe(nodo.get('MediaBox')).map(numeroDe)
  return a === undefined || b === undefined || c === undefined || d === undefined ? undefined : [a, b, c, d]
}

export class DocumentoPdf {
  readonly paginas: ReadonlyArray<PaginaPdf>
  readonly #bytes: Uint8Array
  readonly #xref: Xref
  readonly #objetos = new Map<number, Objeto>()
  readonly #enCurso = new Set<number>()
  readonly #flujosDeObjetos = new Map<number, ReadonlyMap<number, Objeto>>()
  #cifrado: Cifrado | undefined
  #escaneado: ReadonlyMap<number, Entrada> | undefined

  constructor(bytes: Uint8Array) {
    const inicio = vistaDe(bytes).subarray(0, 1024).indexOf('%PDF-')
    if (inicio === -1 || !/%PDF-\d\.\d/.test(vistaDe(bytes).toString('latin1', inicio, inicio + 16))) {
      throw new PdfIlegibleError('el fichero no empieza con la firma %PDF-')
    }
    this.#bytes = inicio > 0 ? bytes.subarray(inicio) : bytes
    this.#xref = leerXref(this.#bytes)
    this.#cifrado = this.#leerCifrado()
    // Lo leído para abrir el cifrado se leyó sin descifrar.
    this.#objetos.clear()
    this.#flujosDeObjetos.clear()
    const catalogo = this.dict(this.#xref.trailer.get('Root'))
    if (!catalogo) throw new PdfIlegibleError('el trailer no apunta a un catálogo (/Root): el PDF está incompleto')
    this.paginas = this.#leerPaginas(catalogo)
  }

  #leerCifrado(): Cifrado | undefined {
    const { trailer } = this.#xref
    if (!trailer.has('Encrypt')) return undefined
    const enc = this.dict(trailer.get('Encrypt'))
    if (!enc) throw new PdfIlegibleError('el trailer declara /Encrypt pero no es un diccionario')
    return cargarCifrado(enc, bytesDe(arregloDe(trailer.get('ID'))[0]), (o) => this.resolver(o))
  }

  #leerPaginas(catalogo: Diccionario): PaginaPdf[] {
    const raiz = this.dict(catalogo.get('Pages'))
    if (!raiz) throw new PdfIlegibleError('el catálogo no tiene /Pages: no hay páginas que leer')
    const paginas: PaginaPdf[] = []
    const visitados = new Set<number>()
    const recorrer = (dict: Diccionario, heredado: Pick<PaginaPdf, 'recursos' | 'caja'>, nivel: number): void => {
      if (paginas.length > MAXIMO_PAGINAS) throw new PdfIlegibleError('el árbol de páginas declara más de 100.000 páginas')
      if (nivel > MAXIMO_NIVELES) throw new PdfIlegibleError('el árbol de páginas supera 64 niveles')
      const propio = { recursos: this.dict(dict.get('Resources')) ?? heredado.recursos, caja: cajaDe(dict) ?? heredado.caja }
      const hijos = arregloDe(dict.get('Kids'))
      if (!hijos.length) paginas.push({ num: paginas.length + 1, dict, ...propio })
      for (const hijo of hijos) {
        if (hijo instanceof Referencia && visitados.size === visitados.add(hijo.num).size) continue
        const d = this.dict(hijo)
        if (d) recorrer(d, propio, nivel + 1)
      }
    }
    recorrer(raiz, { recursos: undefined, caja: CARTA }, 0)
    return paginas
  }

  #objeto(num: number): Objeto {
    const guardado = this.#objetos.get(num)
    if (guardado !== undefined) return guardado
    // Un objeto que se necesita a sí mismo para leerse es nulo.
    if (this.#enCurso.has(num)) return null
    this.#enCurso.add(num)
    try {
      const obj = this.#leerObjeto(num)
      this.#objetos.set(num, obj)
      return obj
    } finally {
      this.#enCurso.delete(num)
    }
  }

  #leerObjeto(num: number): Objeto {
    const entrada = this.#xref.entradas.has(num) ? this.#xref.entradas.get(num) : this.#entradaEscaneada(num)
    if (entrada === undefined || entrada === null) return null
    if (typeof entrada === 'object') {
      const obj = this.#objetosDe(entrada.flujo).get(num)
      if (obj === undefined) throw new PdfIlegibleError(`el objeto ${num} no está en el flujo de objetos ${entrada.flujo}`)
      return obj
    }
    try {
      return this.#enPosicion(entrada, num)
    } catch (e) {
      const otra = this.#entradaEscaneada(num)
      if (typeof otra !== 'number' || otra === entrada) throw e
      return this.#enPosicion(otra, num)
    }
  }

  #entradaEscaneada(num: number): Entrada | undefined {
    this.#escaneado ??= reconstruir(this.#bytes).entradas
    return this.#escaneado.get(num)
  }

  #enPosicion(pos: number, esperado: number): Objeto {
    const cabecera = new Lector(this.#bytes, pos)
    const [num, gen] = [cabecera.leerNumero(), cabecera.leerNumero()]
    cabecera.exigirPalabra('obj')
    if (num !== esperado) throw new PdfIlegibleError(`la xref apunta al objeto ${num} donde debía estar el ${esperado}`)
    const cifrado = this.#cifrado
    const lector = new Lector(this.#bytes, cabecera.pos, cifrado && ((b) => cifrado.descifrarCadena(b, num, gen)))
    const obj = lector.leerObjeto()
    return obj instanceof Map && lector.mirarPalabra() === 'stream' ? lector.leerFlujo(obj, this.#largoDe(obj), num, gen) : obj
  }

  #largoDe(dict: Diccionario): number | undefined {
    try {
      return this.numero(dict, 'Length')
    } catch {
      return undefined // Sin /Length legible, el flujo llega hasta `endstream`.
    }
  }

  #objetosDe(numFlujo: number): ReadonlyMap<number, Objeto> {
    const guardados = this.#flujosDeObjetos.get(numFlujo)
    if (guardados) return guardados
    const flujo = this.#objeto(numFlujo)
    if (!(flujo instanceof Flujo)) throw new PdfIlegibleError(`la xref dice que los objetos están en el flujo ${numFlujo}, que no es un flujo`)
    const datos = this.datosDe(flujo)
    const primero = this.numero(flujo.dict, 'First') ?? 0
    const indice = new Lector(datos)
    const pares = Array.from({ length: this.numero(flujo.dict, 'N') ?? 0 }, () => [indice.leerNumero(), primero + indice.leerNumero()] as const)
    const objetos = new Map(pares.filter(([, pos]) => pos >= primero && pos < datos.length).map(([num, pos]) => [num, new Lector(datos, pos).leerObjeto()]))
    this.#flujosDeObjetos.set(numFlujo, objetos)
    return objetos
  }

  resolver(obj: Objeto | undefined): Objeto {
    let actual = obj ?? null
    for (let i = 0; i < MAXIMO_NIVELES && actual instanceof Referencia; i++) actual = this.#objeto(actual.num)
    return actual
  }

  dict(obj: Objeto | undefined): Diccionario | undefined {
    return dictDe(this.resolver(obj))
  }

  arreglo(d: Diccionario | undefined, clave: string): ReadonlyArray<Objeto> {
    return arregloDe(this.resolver(d?.get(clave)))
  }

  nombre(d: Diccionario | undefined, clave: string): string | undefined {
    return nombreDe(this.resolver(d?.get(clave)))
  }

  numero(d: Diccionario | undefined, clave: string): number | undefined {
    return numeroDe(this.resolver(d?.get(clave)))
  }

  filtros(dict: Diccionario): ReturnType<typeof filtrosDe> {
    return filtrosDe(dict, (o) => this.resolver(o))
  }

  /** Los bytes de un flujo ya descifrados, sin quitarle los filtros. */
  crudoDe({ dict, crudo, num, gen }: Flujo): Uint8Array {
    return this.#cifrado ? this.#cifrado.descifrarFlujo(crudo, num, gen, dict.get('Type') === 'Metadata') : crudo
  }

  datosDe(flujo: Flujo): Uint8Array {
    const { nombres, parms } = this.filtros(flujo.dict)
    return aplicarFiltros(this.crudoDe(flujo), nombres, parms)
  }

  contenidoDe({ dict }: PaginaPdf): Uint8Array {
    const contenido = this.resolver(dict.get('Contents'))
    if (contenido instanceof Flujo) return this.datosDe(contenido)
    return Buffer.concat(arregloDe(contenido).map((x) => this.resolver(x)).filter((x) => x instanceof Flujo).map((f) => this.datosDe(f)))
  }
}
