/**
 * Reconstrucción del texto de una página a partir de los glifos y sus
 * posiciones, con los umbrales medidos en pdf.js (no inventados): así los
 * saltos de línea y los espacios caen donde caen hoy para el usuario.
 *
 * Las constantes son las de pdf.js 6 (su `getTextContent`): 0,102 y 0,6 del
 * tamaño de fuente para espacios en el flujo, 0,2 para el espacio negativo y
 * 0,25 del alto para cerrar una línea. Medido el 2026-12-04 contra sus salidas.
 */
import type { FuentePdf } from './fuente.ts'
import { componer, type Matriz } from './matriz.ts'
import { categoriaDe } from './tablas.ts'

export type ItemTexto = { readonly str: string; readonly hasEOL: boolean }

export type EstadoTexto = {
  tamano: number
  escalaHorizontal: number
  espaciadoCaracter: number
  espaciadoPalabra: number
  subida: number
  matrizTexto: Matriz
  matrizLinea: Matriz
}

export function avanzarMatriz(m: Matriz, tx: number, ty: number): Matriz {
  return [m[0], m[1], m[2], m[3], m[0] * tx + m[2] * ty + m[4], m[1] * tx + m[3] * ty + m[5]]
}

type EstadoItem = {
  inicializado: boolean
  str: string[]
  totalAncho: number
  ancho: number
  alto: number
  prevTransform: Matriz | null
  prevTextRise: number
  escalaAvance: number
  minEspacioFlujo: number
  maxEspacioFlujo: number
  minEspacioSeguimiento: number
  maxEspacioNegativo: number
  noEsEspacio: number
  transform: Matriz | null
  nombreFuente: string
  tieneEOL: boolean
}

// pdf.js normaliza un conjunto fijo de caracteres de compatibilidad (ligaduras
// «fi», «fl», espacios finos, letras de presentación). Se copia su lista: sin
// esto, «oficial» sale «oﬁcial» y no coincide con lo que veía el usuario.
const COMPATIBILIDAD = /([ µ;ຳ -  Ωﬀ-ﬄﬆﬠ-זּטּ-לּמּנּסּףּפּצּ-ﮡﮤ-ﮩﮮ-ﮱﯓ-ﯜﯞ-ﯧﯪ-ﯸﯼﯽﰀ-ﱝﱤ-ﳱﳵ-ﴽﶈﷴﷺﷻﹱﹷﹹﹻﹽ]+)|(ﬅ+)/gu

// Los caracteres de control que algunos generadores dejan al cerrar línea no son texto: pdf.js no
// los emite y un 0x01 en medio de la norma solo rompe la búsqueda literal (medido el 2026-12-04 en
// la Ley 2208 de 2022 del Mintrabajo).
const esControl = (caracter: string): boolean => {
  const codigo = caracter.codePointAt(0) ?? 0
  // Los tres blancos que sí llevan el texto: tab, LF y CR.
  return codigo < 0x20 ? codigo !== 0x09 && codigo !== 0x0a && codigo !== 0x0d : codigo === 0x7f
}

function normalizarUnicode(texto: string): string {
  const limpio = [...texto].filter((caracter) => !esControl(caracter)).join("")
  return limpio.replace(COMPATIBILIDAD, (_todo, rango: string | undefined) => (rango ? rango.normalize("NFKC") : "ſt"))
}

const FACTOR_ESPACIO_SEGUIMIENTO = 0.102
const FACTOR_NO_ESPACIO = 0.03
const FACTOR_ESPACIO_NEGATIVO = -0.2
const FACTOR_ESPACIO_EN_FLUJO_MIN = 0.102
const FACTOR_ESPACIO_EN_FLUJO_MAX = 0.6
const FACTOR_CORTE_LINEA = 0.25

export class AcumuladorTexto {
  private readonly items: ItemTexto[] = []
  private readonly v: EstadoItem = {
    inicializado: false,
    str: [],
    totalAncho: 0,
    ancho: 0,
    alto: 0,
    prevTransform: null,
    prevTextRise: 0,
    escalaAvance: 0,
    minEspacioFlujo: 0,
    maxEspacioFlujo: 0,
    minEspacioSeguimiento: Number.POSITIVE_INFINITY,
    maxEspacioNegativo: Number.NEGATIVE_INFINITY,
    noEsEspacio: Number.NEGATIVE_INFINITY,
    transform: null,
    nombreFuente: '',
    tieneEOL: false,
  }
  private ultimos = [' ', ' ']
  private posicionUltimos = 0
  private ilegible = false
  private fuenteAnterior: { readonly nombre: string; readonly tamano: number } | null = null

  /**
   * pdf.js cierra el trozo cuando cambia el cuerpo o la fuente entre dos cadenas, y ese
   * corte fija el alto con que se mide el salto de línea (`height` del trozo). Sin él, un
   * trozo que empezó en cuerpo grande no ve el salto de una línea de cuerpo pequeño
   * (medido el 2026-12-04 en la Resolución 40654 de 2026 del Minenergia: «Guerrero Gómez —»
   * a 9 pt y «red MME» a 6 pt con 8,14 pt de salto; pdf.js corta, nosotros uníamos).
   */
  private cerrarSiCambiaLaFuente(e: EstadoTexto, nombreFuente: string): void {
    const anterior = this.fuenteAnterior
    this.fuenteAnterior = { nombre: nombreFuente, tamano: e.tamano }
    if (!anterior) return
    if (anterior.nombre !== nombreFuente || anterior.tamano !== e.tamano) this.flush()
  }

  get hayIlegible(): boolean {
    return this.ilegible
  }

  private guardarUltimo(caracter: string): boolean {
    const otro = (this.posicionUltimos + 1) % 2
    const hayEspacio = this.ultimos[this.posicionUltimos] !== ' ' && this.ultimos[otro] === ' '
    this.ultimos[this.posicionUltimos] = caracter
    this.posicionUltimos = otro
    return hayEspacio
  }

  private debeAgregarEspacio(): boolean {
    return this.ultimos[this.posicionUltimos] !== ' ' && this.ultimos[(this.posicionUltimos + 1) % 2] === ' '
  }

  private reiniciarUltimos(): void {
    this.ultimos = [' ', ' ']
    this.posicionUltimos = 0
  }

  private transformActual(e: EstadoTexto, ctm: Matriz): Matriz {
    const fuente = componer(e.matrizTexto, [e.tamano * e.escalaHorizontal, 0, 0, e.tamano, 0, e.subida])
    return componer(ctm, fuente)
  }

  private asegurarItem(e: EstadoTexto, ctm: Matriz, nombreFuente: string): void {
    if (this.v.inicializado) return
    this.v.nombreFuente = nombreFuente
    const t = this.transformActual(e, ctm)
    this.v.transform = t
    this.v.ancho = 0
    this.v.totalAncho = 0
    this.v.alto = Math.hypot(t[2], t[3])
    this.v.escalaAvance = Math.hypot(ctm[0], ctm[1]) * Math.hypot(e.matrizLinea[0], e.matrizLinea[1])
    this.v.minEspacioSeguimiento = e.tamano * FACTOR_ESPACIO_SEGUIMIENTO
    this.v.noEsEspacio = e.tamano * FACTOR_NO_ESPACIO
    this.v.maxEspacioNegativo = e.tamano * FACTOR_ESPACIO_NEGATIVO
    this.v.minEspacioFlujo = e.tamano * FACTOR_ESPACIO_EN_FLUJO_MIN
    this.v.maxEspacioFlujo = e.tamano * FACTOR_ESPACIO_EN_FLUJO_MAX
    this.v.tieneEOL = false
    this.v.inicializado = true
  }

  /** pdf.js `updateAdvanceScale`: al cambiar la escala, el ancho acumulado pasa al total. */
  private actualizarEscalaAvance(e: EstadoTexto, ctm: Matriz): void {
    if (!this.v.inicializado) return
    const escala = Math.hypot(ctm[0], ctm[1]) * Math.hypot(e.matrizLinea[0], e.matrizLinea[1])
    if (escala === this.v.escalaAvance) return
    this.v.totalAncho += this.v.ancho * this.v.escalaAvance
    this.v.ancho = 0
    this.v.escalaAvance = escala
  }

  private flush(): void {
    if (!this.v.inicializado) return
    this.v.totalAncho += this.v.ancho * this.v.escalaAvance
    this.items.push({ str: normalizarUnicode(this.v.str.join('')), hasEOL: this.v.tieneEOL })
    this.v.inicializado = false
    this.v.str = []
  }

  private appendEOL(): void {
    this.reiniciarUltimos()
    if (this.v.inicializado) {
      this.v.tieneEOL = true
      this.flush()
      return
    }
    this.items.push({ str: '', hasEOL: true })
  }

  private pushEspacio(): void {
    this.items.push({ str: ' ', hasEOL: false })
  }

  private espaciosFalsos(s: number, signo: number): boolean {
    if (signo * this.v.minEspacioFlujo <= s && s <= signo * this.v.maxEspacioFlujo) {
      if (this.v.inicializado) {
        this.reiniciarUltimos()
        this.v.str.push(' ')
      }
      return false
    }
    this.flush()
    this.reiniciarUltimos()
    this.pushEspacio()
    return true
  }

  /**
   * Posición del glifo y de la anterior en el eje de lectura: un texto girado compara sus
   * coordenadas intercambiadas, como pdf.js, para que el salto de línea siga siendo vertical.
   */
  private posiciones(t: Matriz): { x: number; y: number; px: number; py: number } | null {
    const previa = this.v.prevTransform
    if (!previa) return null
    let x = t[4]
    let y = t[5]
    let px = previa[4]
    let py = previa[5]
    let giro = -1
    if (t[0] && t[1] === 0 && t[2] === 0) giro = t[0] > 0 ? 0 : 180
    else if (t[1] && t[0] === 0 && t[3] === 0) giro = t[1] > 0 ? 90 : 270
    if (giro === 90) {
      ;[x, y] = [y, x]
      ;[px, py] = [py, px]
    } else if (giro === 180) {
      x = -x
      y = -y
      px = -px
      py = -py
    } else if (giro === 270) {
      ;[x, y] = [-y, -x]
      ;[px, py] = [-py, -px]
    }
    return { x, y, px, py }
  }

  /** Compara la posición del glifo con la última y decide EOL, espacio o nada. */
  private compararConUltima(e: EstadoTexto, ctm: Matriz): boolean {
    const t = this.transformActual(e, ctm)
    const p = this.posiciones(t)
    if (!p) return true
    if (p.px === p.x && p.py === p.y) return true
    const { x, y, px, py } = p
    const s = (x - px) / this.v.escalaAvance
    const l = y - py
    const signo = Math.sign(this.v.ancho || this.v.totalAncho)
    if (s < signo * this.v.maxEspacioNegativo) {
      if (Math.abs(l) > 0.5 * this.v.alto) this.appendEOL()
      else this.flush()
      return true
    }
    const subida = e.subida - this.v.prevTextRise
    const vertical = subida === 0 ? l : l - (t[3] / e.tamano) * subida
    if (Math.abs(vertical) > this.v.alto) {
      this.appendEOL()
      return true
    }
    // Un espacio ya dibujado no se borra porque la palabra siguiente empiece unas décimas de em
    // antes o después: muchos generadores posicionan palabra a palabra con `Td` y su métrica no
    // coincide con la de /Widths (medido el 2026-12-04 en el Decreto 0514 de 2025 del Mintrabajo:
    // «facultadesconstitucionales», «estructuradopor»). Nunca se inventa un espacio: solo se respeta
    // el que el PDF dibuja.
    if (s <= signo * this.v.noEsEspacio && !this.debeAgregarEspacio()) this.reiniciarUltimos()
    if (s <= signo * this.v.minEspacioSeguimiento) {
      if (this.debeAgregarEspacio()) {
        this.reiniciarUltimos()
        this.flush()
        this.pushEspacio()
      } else {
        this.v.ancho += s
      }
    } else if (!this.espaciosFalsos(s, signo)) {
      if (this.v.str.length === 0) {
        this.reiniciarUltimos()
        this.pushEspacio()
      } else {
        this.v.ancho += s
      }
    }
    if (Math.abs(l) > this.v.alto * FACTOR_CORTE_LINEA) this.flush()
    return true
  }

  /** Muestra una cadena de la fuente. El espaciado extra es el número de un TJ. */
  mostrar(bytes: Uint8Array, fuente: FuentePdf, e: EstadoTexto, ctm: Matriz, nombreFuente: string, extraSpacing = 0): void {
    this.cerrarSiCambiaLaFuente(e, nombreFuente)
    this.actualizarEscalaAvance(e, ctm)
    const codigos = fuente.codigos(bytes)
    if (!codigos.length) {
      const avance = e.espaciadoCaracter + extraSpacing
      if (avance) e.matrizTexto = avanzarMatriz(e.matrizTexto, fuente.vertical ? 0 : avance * e.escalaHorizontal, fuente.vertical ? -avance : 0)
      return
    }
    const escala = fuente.matriz[0] * e.tamano
    const ultimo = codigos.length - 1
    codigos.forEach((codigo, indice) => {
      const unicode = fuente.unicode(codigo)
      let avance = e.espaciadoCaracter + (indice === ultimo ? extraSpacing : 0)
      let p = fuente.ancho(codigo) * escala
      if (codigo === 32) avance += e.espaciadoPalabra
      if (unicode === null) {
        this.ilegible = true
        e.matrizTexto = avanzarMatriz(e.matrizTexto, p * e.escalaHorizontal, 0)
        return
      }
      const categoria = categoriaDe(unicode)
      // pdf.js descarta las marcas de formato (guion blando, ZWSP) sin avanzar: no son texto.
      if (categoria.marcaInvisible) return
      if (categoria.espacio) {
        avance += p
        e.matrizTexto = avanzarMatriz(e.matrizTexto, avance * e.escalaHorizontal, 0)
        this.guardarUltimo(' ')
        return
      }
      this.acumularGlifo(unicode, categoria.diacritico ? 0 : p, avance, e, ctm, nombreFuente, categoria.diacritico)
    })
  }

  private acumularGlifo(
    unicode: string,
    p: number,
    avance: number,
    e: EstadoTexto,
    ctm: Matriz,
    nombreFuente: string,
    diacritico = false,
  ): void {
    // Un diacrítico combinante pertenece al carácter anterior: no decide espacios ni saltos.
    const aceptado = diacritico || this.compararConUltima(e, ctm)
    if (!aceptado) {
      e.matrizTexto = avanzarMatriz(e.matrizTexto, p * e.escalaHorizontal, 0)
      return
    }
    this.asegurarItem(e, ctm, nombreFuente)
    p *= e.escalaHorizontal
    e.matrizTexto = avanzarMatriz(e.matrizTexto, p, 0)
    this.v.ancho += p
    if (p) this.v.prevTransform = this.transformActual(e, ctm)
    this.v.prevTextRise = e.subida
    if (this.guardarUltimo(unicode)) this.v.str.push(' ')
    this.v.str.push(unicode)
    if (avance) e.matrizTexto = avanzarMatriz(e.matrizTexto, avance * e.escalaHorizontal, 0)
  }

  terminar(): { items: ReadonlyArray<ItemTexto>; ilegible: boolean } {
    this.flush()
    return { items: this.items, ilegible: this.ilegible }
  }
}
