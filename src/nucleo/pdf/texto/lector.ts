import type { DocumentoPdf, PaginaPdf } from '../documento.ts'
import { PdfIlegibleError } from '../errores.ts'
import { arregloDe, bytesDe, Flujo, nombreDe, type Diccionario, type Objeto } from '../tipos.ts'
import { cargarFuente, type FuentePdf } from './fuente.ts'
import { AcumuladorTexto, type Estado } from './layout.ts'
import { avanzar, componer, IDENTIDAD, matrizDe, matrizO, numeroA } from './matriz.ts'
import { recorrerContenido } from './operadores.ts'

type Ops = ReadonlyArray<Objeto>
type Contexto = { readonly recursos: Diccionario | undefined; readonly pila: Estado[]; readonly nivel: number }

const MAXIMO_NIVEL = 8
const VACIO = new Uint8Array(0)

const ESTADO_INICIAL: Estado = {
  ctm: IDENTIDAD,
  fuente: undefined,
  nombreFuente: '',
  tamano: 0,
  escalaHorizontal: 1,
  espaciadoCaracter: 0,
  espaciadoPalabra: 0,
  interlineado: 0,
  subida: 0,
  matrizTexto: IDENTIDAD,
  matrizLinea: IDENTIDAD,
}

const irALinea = (e: Estado, tx: number, ty: number): void => void (e.matrizTexto = e.matrizLinea = avanzar(e.matrizLinea, tx, ty))
const nuevaLinea = (e: Estado): void => irALinea(e, 0, -e.interlineado)

class LectorContenido {
  readonly #doc: DocumentoPdf
  readonly #acumulador = new AcumuladorTexto()
  readonly #fuentes = new Map<Objeto, FuentePdf | undefined>()

  constructor(doc: DocumentoPdf) {
    this.#doc = doc
  }

  leer(pagina: PaginaPdf): { readonly texto: string; readonly ilegible: boolean } {
    this.#procesar(this.#doc.contenidoDe(pagina), { ...ESTADO_INICIAL }, pagina.recursos, 0)
    return this.#acumulador.terminar()
  }

  #procesar(datos: Uint8Array, estado: Estado, recursos: Diccionario | undefined, nivel: number): void {
    if (nivel > MAXIMO_NIVEL) return this.#acumulador.marcarIlegible()
    const contexto = { recursos, nivel, pila: [] }
    recorrerContenido(datos, (operador, ops) => this.#operadores.get(operador)?.(estado, ops, contexto))
  }

  readonly #operadores = new Map(Object.entries<(e: Estado, ops: Ops, c: Contexto) => void>({
    q: (e, _, { pila }) => void pila.push({ ...e }),
    Q: (e, _, { pila }) => void Object.assign(e, pila.pop()),
    cm: (e, ops) => void (e.ctm = componer(e.ctm, matrizDe(ops))),
    BT: (e) => void (e.matrizTexto = e.matrizLinea = IDENTIDAD),
    Do: (e, ops, c) => this.#formulario(ops[0], e, c),
    gs: (e, ops, c) => this.#estadoGrafico(ops[0], e, c),
    Tf: (e, ops, { recursos }) => {
      e.nombreFuente = nombreDe(ops[0]) ?? ''
      e.tamano = numeroA(ops, 1)
      e.fuente = this.#fuente(this.#doc.dict(recursos?.get('Font'))?.get(e.nombreFuente))
    },
    Tc: (e, ops) => void (e.espaciadoCaracter = numeroA(ops, 0)),
    Tw: (e, ops) => void (e.espaciadoPalabra = numeroA(ops, 0)),
    Tz: (e, ops) => void (e.escalaHorizontal = numeroA(ops, 0) / 100),
    TL: (e, ops) => void (e.interlineado = numeroA(ops, 0)),
    Ts: (e, ops) => void (e.subida = numeroA(ops, 0)),
    Td: (e, ops) => irALinea(e, numeroA(ops, 0), numeroA(ops, 1)),
    TD: (e, ops) => {
      e.interlineado = -numeroA(ops, 1)
      irALinea(e, numeroA(ops, 0), numeroA(ops, 1))
    },
    Tm: (e, ops) => void (e.matrizTexto = e.matrizLinea = matrizDe(ops)),
    'T*': nuevaLinea,
    Tj: (e, ops) => this.#cadena(ops[0], e),
    TJ: (e, ops) => this.#arreglo(ops[0], e),
    "'": (e, ops) => {
      nuevaLinea(e)
      this.#cadena(ops[0], e)
    },
    '"': (e, ops) => {
      e.espaciadoPalabra = numeroA(ops, 0)
      e.espaciadoCaracter = numeroA(ops, 1)
      nuevaLinea(e)
      this.#cadena(ops[2], e)
    },
  }))

  #cadena(obj: Objeto | undefined, e: Estado): void {
    const bytes = bytesDe(obj)
    if (bytes) this.#acumulador.mostrar(bytes, e)
  }

  // Un número en TJ mueve la letra siguiente: es el avance extra de la cadena que lo precede.
  #arreglo(obj: Objeto | undefined, e: Estado): void {
    const escala = ((e.fuente?.vertical ? 1 : -1) * e.tamano) / 1000
    let pendiente: Uint8Array = VACIO
    for (const item of arregloDe(obj)) {
      if (item instanceof Uint8Array) pendiente = pendiente.length ? Buffer.concat([pendiente, item]) : item
      else if (typeof item === 'number' && item !== 0) {
        this.#acumulador.mostrar(pendiente, e, item * escala)
        pendiente = VACIO
      }
    }
    if (pendiente.length) this.#acumulador.mostrar(pendiente, e)
  }

  #fuente(ref: Objeto | undefined): FuentePdf | undefined {
    if (ref === undefined || this.#fuentes.has(ref)) return this.#fuentes.get(ref!)
    let fuente: FuentePdf | undefined
    try {
      const dict = this.#doc.dict(ref)
      fuente = dict && cargarFuente(this.#doc, dict)
    } catch (e) {
      if (!(e instanceof PdfIlegibleError)) throw e
      this.#acumulador.marcarIlegible()
    }
    this.#fuentes.set(ref, fuente)
    return fuente
  }

  #formulario(obj: Objeto | undefined, e: Estado, { recursos, nivel }: Contexto): void {
    const forma = this.#doc.resolver(this.#doc.dict(recursos?.get('XObject'))?.get(nombreDe(obj) ?? ''))
    if (!(forma instanceof Flujo) || this.#doc.nombre(forma.dict, 'Subtype') !== 'Form') return
    const ctm = componer(e.ctm, matrizO(this.#doc.arreglo(forma.dict, 'Matrix'), IDENTIDAD))
    this.#procesar(this.#doc.datosDe(forma), { ...e, ctm, matrizTexto: IDENTIDAD, matrizLinea: IDENTIDAD }, this.#doc.dict(forma.dict.get('Resources')) ?? recursos, nivel + 1)
  }

  #estadoGrafico(obj: Objeto | undefined, e: Estado, { recursos }: Contexto): void {
    const grafico = this.#doc.dict(this.#doc.dict(recursos?.get('ExtGState'))?.get(nombreDe(obj) ?? ''))
    const [ref, tamano] = this.#doc.arreglo(grafico, 'Font')
    if (typeof tamano === 'number') e.tamano = tamano
    e.fuente = this.#fuente(ref) ?? e.fuente
  }
}

/** El texto de una página y si le quedó algo sin poder leer. */
export const textoDePagina = (doc: DocumentoPdf, pagina: PaginaPdf): { readonly texto: string; readonly ilegible: boolean } => new LectorContenido(doc).leer(pagina)
