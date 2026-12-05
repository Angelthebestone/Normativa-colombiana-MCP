/**
 * Recorre el flujo de contenido de una página (y sus formularios /XObject) y
 * entrega el texto por la máquina de `layout.ts`. Aquí solo viven los
 * operadores de texto y el estado gráfico que los posiciona.
 */
import type { DocumentoPdf, PaginaPdf } from '../documento.ts'
import { PdfIlegibleError } from '../errores.ts'
import { arregloDe, bytesDe, campo, type PdfDiccionario, type PdfObjeto } from '../tipos.ts'
import { cargarFuente, type FuentePdf } from './fuente.ts'
import { AcumuladorTexto } from './layout.ts'
import { IDENTIDAD, avanzarMatriz, componer, type Matriz } from './matriz.ts'
import { tokensContenido } from './operadores.ts'

export type ResultadoPagina = { readonly texto: string; readonly ilegible: boolean }

type Estado = {
  ctm: Matriz
  fuente: FuentePdf | null
  fuentePara: string | null
  nombreFuente: string
  tamano: number
  escalaHorizontal: number
  espaciadoCaracter: number
  espaciadoPalabra: number
  interlineado: number
  subida: number
  matrizTexto: Matriz
  matrizLinea: Matriz
}

const MAXIMO_PROFUNDIDAD = 8
const MAXIMO_OPERACIONES = 2_000_000

const estadoInicial = (): Estado => ({
  ctm: IDENTIDAD,
  fuente: null,
  fuentePara: null,
  nombreFuente: '',
  tamano: 0,
  escalaHorizontal: 1,
  espaciadoCaracter: 0,
  espaciadoPalabra: 0,
  interlineado: 0,
  subida: 0,
  matrizTexto: IDENTIDAD,
  matrizLinea: IDENTIDAD,
})

const numero = (ops: ReadonlyArray<PdfObjeto>, i: number): number => {
  const valor = ops[i]
  return valor?.clase === 'numero' ? valor.valor : 0
}

const matrizDe = (ops: ReadonlyArray<PdfObjeto>): Matriz => [numero(ops, 0), numero(ops, 1), numero(ops, 2), numero(ops, 3), numero(ops, 4), numero(ops, 5)]

export class LectorContenido {
  private readonly doc: DocumentoPdf
  private readonly acumulador = new AcumuladorTexto()
  private readonly fuentes = new Map<PdfObjeto, FuentePdf | null>()
  private ilegible = false

  constructor(doc: DocumentoPdf) {
    this.doc = doc
  }

  leer(pagina: PaginaPdf): ResultadoPagina {
    const datos = this.doc.contenidoDePagina(pagina.dict)
    this.procesar(datos, estadoInicial(), pagina.recursos, 0)
    const { items, ilegible } = this.acumulador.terminar()
    const texto = items.map((i) => i.str + (i.hasEOL ? '\n' : '')).join('')
    return { texto, ilegible: ilegible || this.ilegible }
  }

  private fuenteDe(recursos: PdfDiccionario | undefined, nombre: string): FuentePdf | null {
    const fuentes = recursos ? this.doc.dictDe(campo(recursos, 'Font')) : undefined
    const ref = fuentes ? campo(fuentes, nombre) : undefined
    if (ref === undefined) return null
    if (this.fuentes.has(ref)) return this.fuentes.get(ref) ?? null
    let fuente: FuentePdf | null = null
    try {
      const dict = this.doc.dictDe(ref)
      fuente = dict ? cargarFuente(this.doc, dict) : null
    } catch (e) {
      if (!(e instanceof PdfIlegibleError)) throw e
      this.ilegible = true
    }
    this.fuentes.set(ref, fuente)
    return fuente
  }

  private mostrar(bytes: Uint8Array, estado: Estado, extraSpacing = 0): void {
    if (!estado.fuente) {
      this.ilegible = true
      return
    }
    this.acumulador.mostrar(bytes, estado.fuente, estado, estado.ctm, estado.nombreFuente, extraSpacing)
  }

  private procesar(datos: Uint8Array, estado: Estado, recursos: PdfDiccionario | undefined, profundidad: number): void {
    if (profundidad > MAXIMO_PROFUNDIDAD) {
      this.ilegible = true
      return
    }
    const pila: Estado[] = []
    let operandos: PdfObjeto[] = []
    let operaciones = 0
    for (const token of tokensContenido(datos)) {
      if (++operaciones > MAXIMO_OPERACIONES) throw new PdfIlegibleError('la página tiene más de 2 millones de operaciones')
      if (token.tipo === 'operando') {
        operandos.push(token.valor)
        continue
      }
      this.operador(token.valor, operandos, estado, recursos, pila, profundidad)
      operandos = []
    }
  }

  private operador(
    op: string,
    ops: ReadonlyArray<PdfObjeto>,
    estado: Estado,
    recursos: PdfDiccionario | undefined,
    pila: Estado[],
    profundidad: number,
  ): void {
    switch (op) {
      case 'q':
        pila.push({ ...estado, ctm: [...estado.ctm] as Matriz, matrizTexto: [...estado.matrizTexto] as Matriz, matrizLinea: [...estado.matrizLinea] as Matriz })
        return
      case 'Q': {
        const previo = pila.pop()
        if (previo) Object.assign(estado, previo)
        return
      }
      case 'cm':
        estado.ctm = componer(estado.ctm, matrizDe(ops))
        return
      case 'BT':
        estado.matrizTexto = IDENTIDAD
        estado.matrizLinea = IDENTIDAD
        return
      case 'Do':
        this.formulario(ops[0], estado, recursos, profundidad)
        return
      case 'gs':
        this.estadoGrafico(ops[0], estado, recursos)
        return
      default:
        this.operadorTexto(op, ops, estado, recursos)
    }
  }

  /** Operadores que solo ajustan el estado de texto (fuente, matrices, espaciados). */
  private ajustarEstado(op: string, ops: ReadonlyArray<PdfObjeto>, estado: Estado, recursos: PdfDiccionario | undefined): boolean {
    switch (op) {
      case 'Tf': {
        const nombre = ops[0]?.clase === 'nombre' ? ops[0].valor : ''
        estado.nombreFuente = nombre
        estado.tamano = numero(ops, 1)
        if (estado.fuentePara !== nombre) {
          estado.fuente = this.fuenteDe(recursos, nombre)
          estado.fuentePara = nombre
        }
        return true
      }
      case 'Tc':
        estado.espaciadoCaracter = numero(ops, 0)
        return true
      case 'Tw':
        estado.espaciadoPalabra = numero(ops, 0)
        return true
      case 'Tz':
        estado.escalaHorizontal = numero(ops, 0) / 100
        return true
      case 'TL':
        estado.interlineado = numero(ops, 0)
        return true
      case 'Ts':
        estado.subida = numero(ops, 0)
        return true
      case 'Td':
      case 'TD': {
        if (op === 'TD') estado.interlineado = -numero(ops, 1)
        estado.matrizLinea = avanzarMatriz(estado.matrizLinea, numero(ops, 0), numero(ops, 1))
        estado.matrizTexto = estado.matrizLinea
        return true
      }
      case 'Tm':
        estado.matrizTexto = matrizDe(ops)
        estado.matrizLinea = estado.matrizTexto
        return true
      default:
        return false
    }
  }

  /** Operadores que dibujan texto: `Tj`, `TJ`, `'` y `"`. El salto de línea va en `T*`. */
  private operadorTexto(op: string, ops: ReadonlyArray<PdfObjeto>, estado: Estado, recursos: PdfDiccionario | undefined): void {
    if (this.ajustarEstado(op, ops, estado, recursos)) return
    switch (op) {
      case 'T*':
        this.retorno(estado)
        return
      case 'Tj':
        this.mostrarCadena(ops[0], estado)
        return
      case 'TJ':
        this.mostrarArreglo(ops[0], estado)
        return
      case "'":
        this.retorno(estado)
        this.mostrarCadena(ops[0], estado)
        return
      case '"':
        estado.espaciadoPalabra = numero(ops, 0)
        estado.espaciadoCaracter = numero(ops, 1)
        this.retorno(estado)
        this.mostrarCadena(ops[2], estado)
        return
      default:
    }
  }

  private mostrarCadena(obj: PdfObjeto | undefined, estado: Estado): void {
    const bytes = bytesDe(obj)
    if (bytes) this.mostrar(bytes, estado)
  }

  private retorno(estado: Estado): void {
    estado.matrizLinea = avanzarMatriz(estado.matrizLinea, 0, -estado.interlineado)
    estado.matrizTexto = estado.matrizLinea
  }

  private mostrarArreglo(obj: PdfObjeto | undefined, estado: Estado): void {
    const signo = estado.fuente?.vertical ? 1 : -1
    const escala = (signo * estado.tamano) / 1000
    let pendiente: Uint8Array = new Uint8Array(0)
    for (const item of arregloDe(obj)) {
      if (item.clase === 'cadena') {
        pendiente = Buffer.concat([pendiente, item.bytes])
        continue
      }
      if (item.clase !== 'numero' || item.valor === 0) continue
      this.mostrar(pendiente, estado, item.valor * escala)
      pendiente = new Uint8Array(0)
    }
    if (pendiente.length) this.mostrar(pendiente, estado, 0)
  }

  private formulario(obj: PdfObjeto | undefined, estado: Estado, recursos: PdfDiccionario | undefined, profundidad: number): void {
    if (!obj) return
    const resuelto = this.doc.resolver(obj)
    if (resuelto.clase !== 'flujo' || this.doc.nombre(resuelto.dict, 'Subtype') !== 'Form') return
    const m = this.doc.resolver(campo(resuelto.dict, 'Matrix') ?? { clase: 'nulo' })
    const valores = m.clase === 'arreglo' ? m.items.map((x) => (x.clase === 'numero' ? x.valor : 0)) : []
    const matriz: Matriz =
      valores.length >= 6
        ? [valores[0] ?? 1, valores[1] ?? 0, valores[2] ?? 0, valores[3] ?? 1, valores[4] ?? 0, valores[5] ?? 0]
        : IDENTIDAD
    const propios = this.doc.dictDe(campo(resuelto.dict, 'Resources')) ?? recursos
    const copia: Estado = { ...estado, ctm: componer(estado.ctm, matriz), matrizTexto: IDENTIDAD, matrizLinea: IDENTIDAD }
    this.procesar(this.doc.flujo(resuelto.num), copia, propios, profundidad + 1)
  }

  private estadoGrafico(obj: PdfObjeto | undefined, estado: Estado, recursos: PdfDiccionario | undefined): void {
    if (!obj || recursos === undefined) return
    const gs = this.doc.dictDe(campo(recursos, 'ExtGState'))
    const nombre = obj.clase === 'nombre' ? obj.valor : ''
    const dic = gs ? this.doc.dictDe(campo(gs, nombre)) : undefined
    const fuente = dic ? this.doc.resolver(campo(dic, 'Font') ?? { clase: 'nulo' }) : undefined
    if (fuente?.clase !== 'arreglo') return
    const tamano = fuente.items[1]
    if (tamano?.clase === 'numero') estado.tamano = tamano.valor
    const primera = fuente.items[0]
    if (primera?.clase !== 'referencia' && primera?.clase !== 'diccionario') return
    const dict = this.doc.dictDe(primera)
    if (!dict) return
    try {
      estado.fuente = cargarFuente(this.doc, dict)
      estado.fuentePara = null
    } catch (e) {
      if (!(e instanceof PdfIlegibleError)) throw e
      this.ilegible = true
    }
  }
}
