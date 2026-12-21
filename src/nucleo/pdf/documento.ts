import { cargarCifrado, type Cifrado } from './cifrado.ts'
import { PdfIlegibleError } from './errores.ts'
import { aplicarFiltros } from './filtros/index.ts'
import { Lector, vistaDe } from './lexico.ts'
import { arregloDe, bytesDe, dictDe, filtrosDe, Flujo, nombreDe, numeroDe, Referencia, type Diccionario, type Objeto } from './tipos.ts'
import { leerXref, reconstruir, type Entrada, type Xref } from './xref.ts'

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
    if (!/%PDF-\d\.\d/.test(vistaDe(bytes).toString('latin1', 0, 1024))) throw new PdfIlegibleError('el fichero no empieza con la firma %PDF-')
    this.#bytes = bytes
    this.#xref = leerXref(bytes)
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
