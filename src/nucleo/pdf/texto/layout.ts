import type { Renglon } from './cuadros.ts'
import { type FuentePdf, avanzar, componer, type Matriz, normalizarUnicode, IDENTIDAD } from './fuente.ts'

/** El estado gráfico que decide dónde cae cada letra. */
export type Estado = {
  ctm: Matriz
  fuente: FuentePdf | undefined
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

// Umbrales en proporción al cuerpo de letra o al alto del renglón.
const ESPACIO_MINIMO = 0.102
const ESPACIO_MAXIMO = 0.6
const NO_ES_ESPACIO = 0.03
const RETROCESO = -0.2
const CORTE_DE_LINEA = 0.25
// Un hueco así en el mismo renglón separa dos celdas; el texto justificado no llega a tanto.
const HUECO_ENTRE_CELDAS = 6

const lugarDe = (e: Estado): Matriz => componer(e.ctm, componer(e.matrizTexto, [e.tamano * e.escalaHorizontal, 0, 0, e.tamano, 0, e.subida]))
const mover = (e: Estado, tx: number): void => void (e.matrizTexto = avanzar(e.matrizTexto, tx, 0))

/** Las coordenadas de `m` medidas en el sentido de lectura que marca `giro`. */
function enLectura(giro: Matriz, m: Matriz): readonly [number, number] {
  const [a, b, c, d] = giro
  const [x, y] = [m[4], m[5]]
  if (a && b === 0 && c === 0) return a > 0 ? [x, y] : [-x, -y]
  if (b && a === 0 && d === 0) return b > 0 ? [y, x] : [-y, -x]
  return [x, y]
}

export type TextoDePagina = { readonly texto: string; readonly ilegible: boolean; readonly renglones: ReadonlyArray<Renglon> }

/** Junta las letras en palabras y renglones según la distancia que las separa. */
export class AcumuladorTexto {
  readonly #trozos: string[] = []
  #ilegible = false
  // Dónde empieza y acaba cada trozo, para saber en qué columna está su renglón.
  readonly #lugares = new Map<number, Omit<Renglon, 'texto'> & { readonly alto: number }>()
  #inicio: Matriz = IDENTIDAD
  // El trozo abierto: sus letras, lo que ha avanzado y las medidas con que empezó.
  #letras: string[] = []
  #ancho = 0
  #anchoPrevio = 0
  #alto = 0
  #escala = 0
  #cuerpo = 0
  #anterior: Matriz | undefined
  #subidaAnterior = 0
  #penultima = ' '
  #ultima = ' '
  #fuente: string | undefined
  #tamano = 0

  marcarIlegible(): void {
    this.#ilegible = true
  }

  terminar(): TextoDePagina {
    this.#cerrar()
    return { texto: this.#trozos.join(''), ilegible: this.#ilegible, renglones: this.#renglones() }
  }

  #renglones(): ReadonlyArray<Renglon> {
    const salida: Renglon[] = []
    let abierto: Renglon | undefined
    this.#trozos.forEach((trozo, i) => {
      const lugar = this.#lugares.get(i)
      if (abierto && (trozo === '\n' || (lugar && lugar.x - abierto.xFin > lugar.alto * HUECO_ENTRE_CELDAS))) {
        salida.push(abierto)
        abierto = undefined
      }
      if (abierto) abierto = { ...abierto, texto: abierto.texto + trozo, x: Math.min(abierto.x, lugar?.x ?? abierto.x), xFin: Math.max(abierto.xFin, lugar?.xFin ?? abierto.xFin) }
      else if (lugar) abierto = { texto: trozo, x: lugar.x, xFin: lugar.xFin, y: lugar.y }
    })
    return abierto ? [...salida, abierto] : salida
  }

  get #hayEspacio(): boolean {
    return this.#penultima !== ' ' && this.#ultima === ' '
  }

  #anotar(letra: string): void {
    this.#penultima = this.#ultima
    this.#ultima = letra
  }

  #olvidar(): void {
    this.#penultima = this.#ultima = ' '
  }

  #cerrar(fin = ''): void {
    if (this.#letras.length) {
      this.#anchoPrevio += this.#ancho * this.#escala
      this.#lugares.set(this.#trozos.length, { x: this.#inicio[4], xFin: (this.#anterior ?? this.#inicio)[4], y: this.#inicio[5], alto: this.#alto })
      this.#trozos.push(normalizarUnicode(this.#letras.join('')))
      this.#letras = []
    }
    if (fin) {
      this.#olvidar()
      this.#trozos.push(fin)
    }
  }

  #abrir(e: Estado): void {
    const lugar = lugarDe(e)
    this.#inicio = lugar
    this.#ancho = 0
    this.#anchoPrevio = 0
    this.#alto = Math.hypot(lugar[2], lugar[3])
    this.#escala = this.#escalaDe(e)
    this.#cuerpo = e.tamano
  }

  #escalaDe({ ctm, matrizLinea }: Estado): number {
    return Math.hypot(ctm[0], ctm[1]) * Math.hypot(matrizLinea[0], matrizLinea[1])
  }

  #ajustarEscala(e: Estado): void {
    if (!this.#letras.length) return
    const escala = this.#escalaDe(e)
    if (escala === this.#escala) return
    this.#anchoPrevio += this.#ancho * this.#escala
    this.#ancho = 0
    this.#escala = escala
  }

  // Decide si entre la última letra y la que viene hay un espacio, un renglón nuevo o nada.
  #separar(e: Estado): void {
    if (!this.#anterior) return
    const lugar = lugarDe(e)
    const [x, y] = enLectura(lugar, lugar)
    const [px, py] = enLectura(lugar, this.#anterior)
    if (px === x && py === y) return
    const hueco = (x - px) / this.#escala
    const salto = y - py
    const signo = Math.sign(this.#ancho || this.#anchoPrevio)
    if (hueco < signo * (this.#cuerpo * RETROCESO)) return this.#cerrar(Math.abs(salto) > 0.5 * this.#alto ? '\n' : '')
    const subida = e.subida - this.#subidaAnterior
    if (Math.abs(subida === 0 ? salto : salto - (lugar[3] / e.tamano) * subida) > this.#alto) return this.#cerrar('\n')
    if (hueco <= signo * (this.#cuerpo * NO_ES_ESPACIO) && !this.#hayEspacio) this.#olvidar()
    if (hueco <= signo * (this.#cuerpo * ESPACIO_MINIMO)) {
      if (this.#hayEspacio) this.#cerrar(' ')
      else this.#ancho += hueco
    } else if (!this.#letras.length || !(hueco <= signo * (this.#cuerpo * ESPACIO_MAXIMO))) this.#cerrar(' ')
    else {
      this.#olvidar()
      this.#letras.push(' ')
      this.#ancho += hueco
    }
    if (Math.abs(salto) > this.#alto * CORTE_DE_LINEA) this.#cerrar()
  }

  mostrar(bytes: Uint8Array, e: Estado, extra = 0): void {
    const { fuente } = e
    if (!fuente) return this.marcarIlegible()
    if (this.#fuente !== undefined && (this.#fuente !== e.nombreFuente || this.#tamano !== e.tamano)) this.#cerrar()
    this.#fuente = e.nombreFuente
    this.#tamano = e.tamano
    this.#ajustarEscala(e)
    const glifos = fuente.glifos(bytes)
    if (!glifos.length) {
      const avance = e.espaciadoCaracter + extra
      if (avance) e.matrizTexto = avanzar(e.matrizTexto, fuente.vertical ? 0 : avance * e.escalaHorizontal, fuente.vertical ? -avance : 0)
    }
    glifos.forEach(({ codigo, unicode, ancho, categoria }, i) => {
      const propio = ancho * (fuente.escala * e.tamano)
      const avance = e.espaciadoCaracter + (i === glifos.length - 1 ? extra : 0) + (codigo === 32 ? e.espaciadoPalabra : 0)
      if (unicode === undefined) {
        this.marcarIlegible()
        mover(e, propio * e.escalaHorizontal)
      } else if (categoria === 'espacio') {
        mover(e, (avance + propio) * e.escalaHorizontal)
        this.#anotar(' ')
      } else if (categoria !== 'invisible') {
        const diacritico = categoria === 'diacritico'
        if (!diacritico) this.#separar(e)
        this.#agregar(unicode, diacritico ? 0 : propio * e.escalaHorizontal, e)
        if (avance) mover(e, avance * e.escalaHorizontal)
      }
    })
  }

  #agregar(unicode: string, ancho: number, e: Estado): void {
    if (!this.#letras.length) this.#abrir(e)
    mover(e, ancho)
    this.#ancho += ancho
    if (ancho) this.#anterior = lugarDe(e)
    this.#subidaAnterior = e.subida
    if (this.#hayEspacio) this.#letras.push(' ')
    this.#anotar(unicode)
    this.#letras.push(unicode)
  }
}
