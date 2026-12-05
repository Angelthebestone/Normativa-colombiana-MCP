/**
 * Documento PDF abierto: resuelve referencias, descifra objetos y arma el árbol
 * de páginas. Todo lo que hay por encima trabaja con `PdfObjeto` y ya no ve
 * bytes del fichero.
 */
import { cargarCifrado, type Cifrado } from './cifrado/estandar.ts'
import { PdfIlegibleError } from './errores.ts'
import { aplicarFiltros } from './filtros/index.ts'
import { Lector } from './lexico.ts'
import { paginasDe, type PaginaPdf } from './paginas.ts'
export type { PaginaPdf } from './paginas.ts'
import { reconstruir, type EntradaXref, type Xref, leerXref } from './xref.ts'
import {
  NULO,
  arregloDe,
  booleanoDe,
  bytesDe,
  campo,
  dictDe,
  esFlujo,
  nombreDe,
  numeroDe,
  type PdfDiccionario,
  type PdfObjeto,
} from './tipos.ts'

const CABECERA = /%PDF-\d\.\d/

export class DocumentoPdf {
  readonly bytes: Uint8Array
  private readonly xref: Xref
  private readonly catalogo: PdfDiccionario | undefined
  private readonly cifrado: Cifrado | undefined
  private readonly cache = new Map<number, PdfObjeto>()
  private readonly enCurso = new Set<number>()
  private readonly flujosDeObjetos = new Map<number, Map<number, PdfObjeto>>()
  private escaneado: Map<number, EntradaXref> | undefined
  private paginasCache: PaginaPdf[] | undefined

  /** `catalogo` va sin resolver en las instancias de sondeo: solo se usa `resolver` para leer /Encrypt. */
  private constructor(bytes: Uint8Array, xref: Xref, cifrado: Cifrado | undefined, catalogo: PdfDiccionario | undefined) {
    this.bytes = bytes
    this.xref = xref
    this.cifrado = cifrado
    this.catalogo = catalogo
  }

  static cargar(bytes: Uint8Array): DocumentoPdf {
    const cabecera = Buffer.from(bytes.buffer, bytes.byteOffset, Math.min(bytes.byteLength, 1024)).toString('latin1')
    if (!CABECERA.test(cabecera)) throw new PdfIlegibleError('el fichero no empieza con la firma %PDF-')
    const xref = leerXref(bytes)
    // Primero el cifrado y después /Root. El diccionario /Encrypt no va cifrado
    // ni dentro de un /ObjStm (ISO 32000-1, §7.6.1 y §7.5.7), así que se lee sin
    // clave; el catálogo sí puede estar en un /ObjStm cifrado (PDF 1.5+) y hay
    // que descifrarlo antes de descomprimirlo, o FlateDecode recibe el cifrado.
    const sonda = new DocumentoPdf(bytes, xref, undefined, undefined)
    const cifrado = sonda.cifradoDe(xref.trailer)
    const conClave = cifrado ? new DocumentoPdf(bytes, xref, cifrado, undefined) : sonda
    return new DocumentoPdf(bytes, xref, cifrado, conClave.resolverCatalogo())
  }

  /** El catálogo, ya con la clave del documento: un /Root en /ObjStm lo necesita. */
  private resolverCatalogo(): PdfDiccionario {
    const root = dictDe(this.resolver(campo(this.xref.trailer, 'Root') ?? NULO))
    if (!root) {
      throw new PdfIlegibleError('el trailer no apunta a un catálogo (/Root): el PDF está incompleto')
    }
    return root
  }

  /** El /Encrypt no va cifrado; /ID[0] es la sal que comparten todos los objetos. */
  private cifradoDe(trailer: PdfDiccionario): Cifrado | undefined {
    const referencia = campo(trailer, 'Encrypt')
    if (referencia === undefined) return undefined
    const enc = dictDe(this.resolver(referencia))
    if (!enc) throw new PdfIlegibleError('el trailer declara /Encrypt pero no es un diccionario')
    const id = bytesDe(arregloDe(campo(trailer, 'ID'))[0])
    return cargarCifrado(enc, id, (obj) => this.resolver(obj))
  }

  get totalPaginas(): number {
    return this.paginas().length
  }

  paginas(): PaginaPdf[] {
    if (!this.paginasCache) {
      if (!this.catalogo) throw new PdfIlegibleError('el catálogo no se resolvió al abrir el documento')
      this.paginasCache = paginasDe(this, this.catalogo)
    }
    return this.paginasCache
  }

  objeto(num: number): PdfObjeto {
    const guardado = this.cache.get(num)
    if (guardado) return guardado
    if (this.enCurso.has(num)) return NULO
    this.enCurso.add(num)
    try {
      const obj = this.leerObjeto(num)
      this.cache.set(num, obj)
      return obj
    } finally {
      this.enCurso.delete(num)
    }
  }

  private leerObjeto(num: number): PdfObjeto {
    const entrada = this.entrada(num)
    if (!entrada || entrada.clase === 'libre') return NULO
    if (entrada.clase === 'comprimido') return this.deFlujoDeObjetos(entrada, num)
    try {
      return this.enOffset(entrada.offset, num)
    } catch (e) {
      // Un offset de la xref que no cuadra es lo habitual en PDF editados a mano.
      const alternativa = this.offsetEscaneado(num)
      if (alternativa === undefined || alternativa === entrada.offset) throw e
      return this.enOffset(alternativa, num)
    }
  }

  private entrada(num: number): EntradaXref | undefined {
    const e = this.xref.entradas.get(num)
    if (e) return e
    this.escanear()
    return this.escaneado?.get(num)
  }

  private offsetEscaneado(num: number): number | undefined {
    this.escanear()
    const e = this.escaneado?.get(num)
    return e?.clase === 'offset' ? e.offset : undefined
  }

  private escanear(): void {
    if (this.escaneado) return
    this.escaneado = reconstruir(this.bytes).entradas
  }

  private enOffset(offset: number, esperado: number): PdfObjeto {
    const base = new Lector(this.bytes, offset)
    const num = base.leerNumero()
    const gen = base.leerNumero()
    base.exigirPalabra('obj')
    if (num !== esperado) {
      throw new PdfIlegibleError(`la xref apunta al objeto ${num} donde debía estar el ${esperado}`)
    }
    const descifrar = this.cifrado?.descifrarCadena
    const lector = new Lector(this.bytes, base.pos, descifrar ? (b) => descifrar(b, num, gen) : undefined)
    const obj = lector.leerObjeto(true)
    if (obj.clase === 'diccionario' && lector.mirarPalabra() === 'stream') {
      const largo = this.largoDeFlujo(obj)
      return lector.leerFlujo(obj, largo, num, gen)
    }
    return obj
  }

  /** /Length puede ser una referencia; si no se puede resolver, se busca `endstream`. */
  private largoDeFlujo(dict: PdfDiccionario): number | undefined {
    const valor = campo(dict, 'Length')
    if (valor === undefined) return undefined
    if (valor.clase === 'numero') return valor.valor
    if (valor.clase !== 'referencia') return undefined
    try {
      return numeroDe(this.resolver(valor))
    } catch {
      return undefined
    }
  }

  private deFlujoDeObjetos(entrada: Extract<EntradaXref, { clase: 'comprimido' }>, num: number): PdfObjeto {
    const objetos = this.objetosDelFlujo(entrada.flujo)
    const obj = objetos.get(num)
    if (!obj) throw new PdfIlegibleError(`el objeto ${num} no está en el flujo de objetos ${entrada.flujo}`)
    return obj
  }

  private objetosDelFlujo(numFlujo: number): Map<number, PdfObjeto> {
    const guardado = this.flujosDeObjetos.get(numFlujo)
    if (guardado) return guardado
    const obj = this.objeto(numFlujo)
    if (!esFlujo(obj)) throw new PdfIlegibleError(`la xref dice que los objetos están en el flujo ${numFlujo}, que no es un flujo`)
    const datos = this.flujo(numFlujo)
    const n = numeroDe(this.resolver(campo(obj.dict, 'N') ?? NULO)) ?? 0
    const primero = numeroDe(this.resolver(campo(obj.dict, 'First') ?? NULO)) ?? 0
    const lector = new Lector(datos, 0)
    const pares: Array<[number, number]> = []
    for (let i = 0; i < n; i++) pares.push([lector.leerNumero(), lector.leerNumero()])
    const objetos = new Map<number, PdfObjeto>()
    this.flujosDeObjetos.set(numFlujo, objetos)
    for (const [numeroObjeto, offset] of pares) {
      if (offset < 0 || primero + offset >= datos.length) continue
      // Las cadenas dentro de un /ObjStm ya vienen descifradas con el flujo.
      const interno = new Lector(datos, primero + offset)
      objetos.set(numeroObjeto, interno.leerObjeto(true))
    }
    return objetos
  }

  resolver(obj: PdfObjeto): PdfObjeto {
    let actual = obj
    for (let i = 0; i < 64 && actual.clase === 'referencia'; i++) actual = this.objeto(actual.num)
    return actual
  }

  dictDe(obj: PdfObjeto | undefined): PdfDiccionario | undefined {
    return obj === undefined ? undefined : dictDe(this.resolver(obj))
  }

  /** Nombre de un campo que puede ser referencia. */
  nombre(campoDe: PdfDiccionario | undefined, clave: string): string | undefined {
    const v = campoDe === undefined ? undefined : campo(campoDe, clave)
    return v === undefined ? undefined : nombreDe(this.resolver(v))
  }

  numero(campoDe: PdfDiccionario | undefined, clave: string): number | undefined {
    const v = campoDe === undefined ? undefined : campo(campoDe, clave)
    return v === undefined ? undefined : numeroDe(this.resolver(v))
  }

  booleano(campoDe: PdfDiccionario | undefined, clave: string): boolean | undefined {
    const v = campoDe === undefined ? undefined : campo(campoDe, clave)
    return v === undefined ? undefined : booleanoDe(this.resolver(v))
  }

  /** Bytes de un flujo ya descifrados, sin aplicar filtros (una imagen DCT va tal cual). */
  flujoCrudo(num: number): { dict: PdfDiccionario; datos: Uint8Array } {
    const obj = this.objeto(num)
    if (!esFlujo(obj)) throw new PdfIlegibleError(`el objeto ${num} debía ser un flujo y no lo es`)
    const metadatos = nombreDe(campo(obj.dict, 'Type')) === 'Metadata'
    const datos = this.cifrado ? this.cifrado.descifrarFlujo(obj.crudo, obj.num, obj.gen, metadatos) : obj.crudo
    return { dict: obj.dict, datos }
  }

  /** Bytes de un flujo descifrados y decodificados (Flate, LZW, ASCII…). */
  flujo(num: number): Uint8Array {
    const { dict, datos } = this.flujoCrudo(num)
    const filtros = this.filtros(dict)
    return aplicarFiltros(datos, filtros.nombres, filtros.parms)
  }

  filtros(dict: PdfDiccionario): { nombres: string[]; parms: ReadonlyArray<PdfDiccionario | undefined> } {
    const filtro = campo(dict, 'Filter')
    const parms = campo(dict, 'DecodeParms')
    const f = filtro === undefined ? undefined : this.resolver(filtro)
    const p = parms === undefined ? undefined : this.resolver(parms)
    return {
      nombres: nombresDe(f),
      parms: parmsDe(p).map((x) => this.dictDe(x)),
    }
  }

  /** Bytes del /Contents de una página (un flujo o la unión de su arreglo). */
  contenidoDePagina(dict: PdfDiccionario): Uint8Array {
    const ref = campo(dict, 'Contents')
    if (ref === undefined) return new Uint8Array(0)
    const obj = this.resolver(ref)
    if (obj.clase === 'flujo') return this.flujo(obj.num)
    if (obj.clase !== 'arreglo') return new Uint8Array(0)
    const partes: Uint8Array[] = []
    for (const x of obj.items) {
      const r = this.resolver(x)
      if (r.clase === 'flujo') partes.push(this.flujo(r.num))
    }
    return Buffer.concat(partes)
  }

  get catalog(): PdfDiccionario {
    if (!this.catalogo) throw new PdfIlegibleError('el catálogo no se resolvió al abrir el documento')
    return this.catalogo
  }
}

function nombresDe(f: PdfObjeto | undefined): string[] {
  if (f === undefined) return []
  if (f.clase === 'nombre') return [f.valor]
  if (f.clase !== 'arreglo') return []
  return f.items.flatMap((x) => (x.clase === 'nombre' ? [x.valor] : []))
}

function parmsDe(p: PdfObjeto | undefined): ReadonlyArray<PdfObjeto> {
  if (p === undefined) return []
  if (p.clase === 'diccionario') return [p]
  if (p.clase !== 'arreglo') return []
  return p.items
}

