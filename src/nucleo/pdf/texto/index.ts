import { DocumentoPdf, type PaginaPdf } from '../documento.ts'
import { PdfIlegibleError, arregloDe, bytesDe, type Diccionario, Flujo, nombreDe, type Objeto } from '../tipos.ts'
import { esBlanco, Lector, vistaDe } from '../lexico.ts'
import { sinCedulasNiCorreos } from '../../parse/cedulas.ts'
import { avanzar, cargarFuente, componer, type FuentePdf, IDENTIDAD, matrizDe, matrizO, numeroA } from './fuente.ts'
import { type Composicion, conColumnas } from './cuadros.ts'
import { type Deducir, letrasPorConsenso } from './letras.ts'
import { AcumuladorTexto, type Estado, type TextoDePagina } from './layout.ts'

const MAXIMO_OPERACIONES = 2_000_000
const CONSTANTES = new Set(['true', 'false', 'null'])
const TRAS_IMAGEN = '/[<('

// Una imagen incrustada va de BI a EI, con sus bytes en crudo tras ID.
function saltarImagen(lector: Lector, datos: Buffer): void {
  for (;;) {
    lector.saltarEspacios()
    if (lector.byte < 0) return
    if (lector.enObjeto()) {
      lector.leerObjeto(false)
      continue
    }
    const palabra = lector.leerPalabra()
    if (palabra === 'EI') return
    if (palabra === 'ID') break
    if (!palabra) lector.pos++
  }
  if (esBlanco(lector.byte)) lector.pos++
  for (let i = lector.pos; (i = datos.indexOf('EI', i + 1, 'latin1')) >= 0; ) {
    const despues = datos[i + 2]
    if (!esBlanco(datos[i - 1]) || (despues !== undefined && !esBlanco(despues) && !TRAS_IMAGEN.includes(String.fromCharCode(despues)))) continue
    lector.pos = i + 2
    return
  }
  lector.pos = datos.length
}

/** Recorre un flujo de contenido y entrega cada operador con sus operandos. */
export function recorrerContenido(datos: Uint8Array, operar: (operador: string, operandos: ReadonlyArray<Objeto>) => void): void {
  const lector = new Lector(datos)
  let operandos: Objeto[] = []
  for (let n = 0; ; n++) {
    lector.saltarEspacios()
    if (lector.byte < 0) return
    if (n >= MAXIMO_OPERACIONES) throw new PdfIlegibleError('la página tiene más de 2 millones de operaciones')
    if (lector.enNumero()) operandos.push(lector.leerNumero())
    else if (lector.enObjeto()) operandos.push(lector.leerObjeto(false))
    else {
      const palabra = lector.leerPalabra()
      if (!palabra) lector.pos++
      else if (CONSTANTES.has(palabra)) operandos.push(null)
      else {
        if (palabra === 'BI') saltarImagen(lector, vistaDe(datos))
        operar(palabra, operandos)
        operandos = []
      }
    }
  }
}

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

  readonly #deducir: Deducir | undefined

  constructor(doc: DocumentoPdf, deducir?: Deducir) {
    this.#doc = doc
    this.#deducir = deducir
  }

  leer(pagina: PaginaPdf): TextoDePagina {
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
      fuente = dict && cargarFuente(this.#doc, dict, (codigo) => this.#deducir?.(dict, codigo))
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

// ISO 32000-1 tabla 165: bits Invisible (1), Hidden (2) y NoView (32).
const MASCARA_ANOTACION_OCULTA = 1 | 2 | 32
const DECODIFICADOR_UTF16BE = new TextDecoder('utf-16be')
const DECODIFICADOR_UTF8 = new TextDecoder('utf-8')
const DECODIFICADOR_PDF = new TextDecoder('windows-1252')

function decodificarCadenaPdf(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return DECODIFICADOR_UTF16BE.decode(bytes.subarray(2))
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return DECODIFICADOR_UTF8.decode(bytes.subarray(3))
  return DECODIFICADOR_PDF.decode(bytes)
}

/** Textos visibles de anotaciones `/FreeText` (`/Contents`), sin metadatos de autor ni datos personales. */
function anotacionesVisibles(doc: DocumentoPdf, pagina: PaginaPdf, base: string, vistos: Set<string>): string[] {
  const normalizadoBase = base.replace(/\s+/g, ' ')
  const textos: string[] = []
  for (const item of doc.arreglo(pagina.dict, 'Annots')) {
    const annot = doc.dict(item)
    if (!annot || doc.nombre(annot, 'Subtype') !== 'FreeText') continue
    if (((doc.numero(annot, 'F') ?? 0) & MASCARA_ANOTACION_OCULTA) !== 0) continue
    const bytes = bytesDe(doc.resolver(annot.get('Contents')))
    if (!bytes) continue
    const limpio = sinCedulasNiCorreos(decodificarCadenaPdf(bytes)).replace(/\s+/g, ' ').trim()
    if (!limpio || normalizadoBase.includes(limpio) || vistos.has(limpio)) continue
    vistos.add(limpio)
    textos.push(limpio)
  }
  return textos
}

/** El texto de una página y si le quedó algo sin poder leer. */
export const textoDePagina = (doc: DocumentoPdf, pagina: PaginaPdf, deducir?: Deducir): TextoDePagina => new LectorContenido(doc, deducir).leer(pagina)

/** El texto de un PDF y los números de las páginas con letras que no se pudieron leer o que se dedujeron. */
type TextoPdf = { readonly texto: string; readonly totalPaginas: number; readonly ilegibles: ReadonlyArray<number>; readonly deducidas: ReadonlyArray<number> }

/** Con `cuadros`, cada celda de un cuadro comparativo va rotulada con su columna. */
export function textoDePdf(bytes: Uint8Array, { cuadros }: { readonly cuadros?: Composicion | undefined } = {}): TextoPdf {
  const doc = new DocumentoPdf(bytes)
  const vistos = new Set<string>()
  const primeras = doc.paginas.map((p) => textoDePagina(doc, p))
  const deducir = primeras.some((l) => l.ilegible) ? letrasPorConsenso(doc) : undefined
  const leidas = doc.paginas.map((p, i) => ({ ...(deducir && primeras[i]!.ilegible ? textoDePagina(doc, p, deducir) : primeras[i]!), ancho: p.caja[2] - p.caja[0] }))
  const textos = cuadros ? conColumnas(leidas, cuadros) : leidas.map((l) => l.texto)
  const paginas = doc.paginas.map((p, i) => {
    const texto = textos[i]!
    const extras = anotacionesVisibles(doc, p, leidas[i]!.texto, vistos)
    return { num: p.num, ilegible: leidas[i]!.ilegible, texto: extras.length ? [texto, ...extras].filter(Boolean).join('\n') : texto }
  })
  const texto = paginas.map((p) => p.texto).join('\n')
  return {
    texto: texto.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n'),
    totalPaginas: paginas.length,
    ilegibles: paginas.filter((p) => p.ilegible).map((p) => p.num),
    deducidas: doc.paginas.filter((_, i) => leidas[i]!.texto !== primeras[i]!.texto).map((p) => p.num),
  }
}
