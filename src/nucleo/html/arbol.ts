import { decodeHTML, decodeHTMLAttribute } from 'entities/lib/decode.js'

// Un texto es su cadena: envolverlo en un objeto costaba memoria en páginas de decenas de miles de nodos.
type Hijo = Elemento | string

const ESPACIO = ' '
const SUELTO = '#suelto'
const ATRIBUTO = /[\s/]*([^\s/>][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g

export class Elemento {
  padre: Elemento | null
  nombre: string
  hijos: Hijo[] = []
  #crudo: string
  #atributos: Map<string, string> | undefined

  constructor(padre: Elemento | null, nombre: string, crudo: string, inicio: number, pagina = padre!.pagina) {
    this.padre = padre
    this.nombre = nombre
    this.#crudo = crudo
    this.pagina = pagina
    this.inicio = inicio
    this.hasta = this.pagina.elementos.push(this)
    this.orden = this.hasta - 1
  }

  readonly pagina: Pagina
  // Dónde está su etiqueta en el código de la página.
  readonly inicio: number
  readonly orden: number
  // Los descendientes son los que van de `orden` a `hasta`: recorrerlos no baja por el árbol.
  hasta: number
  // Quitado de la página o dentro de algo quitado.
  suelto = false

  // Los atributos se leen al pedirlos: la mayoría de los nodos de una página nunca se consultan.
  atributo(nombre: string): string | undefined {
    if (!this.#crudo) return undefined
    if (!this.#atributos) {
      this.#atributos = new Map()
      for (const m of this.#crudo.matchAll(ATRIBUTO)) {
        const clave = m[1]!.toLowerCase()
        const valor = m[2] ?? m[3] ?? m[4] ?? ''
        if (!this.#atributos.has(clave)) this.#atributos.set(clave, valor.includes('&') ? decodeHTMLAttribute(valor) : valor)
      }
    }
    return this.#atributos.get(nombre)
  }

  // El primer hijo va en un arreglo justo: `push` sobre uno vacío reserva 17 huecos y casi todos tienen uno.
  anadir(hijo: Hijo): void {
    if (this.hijos.length) this.hijos.push(hijo)
    else this.hijos = [hijo]
  }

  /** Si esa posición del código cae en sus atributos. */
  trae(posicion: number): boolean {
    const desde = this.inicio + 1 + this.nombre.length
    return posicion >= desde && posicion < desde + this.#crudo.length
  }

  /** Falso si ningún atributo puede contener `valor`: evita leerlos en casi todos los nodos que un selector descarta. */
  puedeTraer(valor: string): boolean {
    return this.#crudo.length > valor.length && (this.#crudo.includes(valor) || this.#crudo.includes('&'))
  }

  /** Deja en su sitio un texto suelto que ningún selector ve. */
  volverTexto(texto: string): void {
    for (let i = this.orden; i < this.hasta; i++) this.pagina.elementos[i]!.suelto = true
    this.nombre = SUELTO
    this.hijos = texto ? [texto] : []
  }
}

/** Los elementos de una página en el orden del documento, con índices que se arman la primera vez que se usan. */
export class Pagina {
  readonly elementos: Elemento[] = []
  readonly #html: string
  readonly #conLiteral = new Map<string, Elemento[]>()
  #porNombre: Map<string, Elemento[]> | undefined

  constructor(html: string) {
    this.#html = html
  }

  conNombre(nombre: string): ReadonlyArray<Elemento> {
    if (!this.#porNombre) {
      this.#porNombre = new Map()
      for (const e of this.elementos) {
        const grupo = this.#porNombre.get(e.nombre)
        if (grupo) grupo.push(e)
        else this.#porNombre.set(e.nombre, [e])
      }
    }
    return this.#porNombre.get(nombre) ?? []
  }

  /** Los elementos con ese literal en los atributos: se busca en el código y no elemento por elemento. O(página + apariciones · log elementos). */
  conLiteral(literal: string): ReadonlyArray<Elemento> {
    const sabidos = this.#conLiteral.get(literal)
    if (sabidos) return sabidos
    const hallados: Elemento[] = []
    for (let i = this.#html.indexOf(literal); i >= 0; i = this.#html.indexOf(literal, i + literal.length)) {
      const e = this.#elementoEn(i)
      if (e !== hallados.at(-1) && e?.trae(i)) hallados.push(e)
    }
    this.#conLiteral.set(literal, hallados)
    return hallados
  }

  // El último elemento que empieza antes de esa posición.
  #elementoEn(posicion: number): Elemento | undefined {
    let [bajo, alto] = [0, this.elementos.length - 1]
    while (bajo < alto) {
      const medio = (bajo + alto + 1) >> 1
      if (this.elementos[medio]!.inicio <= posicion) bajo = medio
      else alto = medio - 1
    }
    return this.elementos[bajo]
  }
}

const CIERRAN_P = 'p h1 h2 h3 h4 h5 h6 address article aside blockquote details div dl fieldset figcaption figure footer form header hr main nav ol pre section table ul'
const DE_LISTA: ReadonlySet<string> = new Set(['li', 'ol', 'ul'])
const FORMULARIO = 'input option optgroup select button datalist textarea'
type Regla = { readonly cierra?: ReadonlySet<string>; readonly vacio?: true; readonly crudo?: RegExp; readonly ajeno?: RegExp }
const conjunto = (nombres: string): ReadonlySet<string> => new Set(nombres.split(' '))
const cierreDe = (nombre: string, fin = '[\\s>]'): RegExp => new RegExp(`</${nombre}${fin}`, 'gi')

/** Lo que hace cada etiqueta al abrirse; las que no están aquí solo anidan. */
const REGLAS: ReadonlyMap<string, Regla> = new Map<string, Regla>([
  ...CIERRAN_P.split(' ').map((t) => [t, { cierra: conjunto('p') }] as const),
  ...'select output button datalist'.split(' ').map((t) => [t, { cierra: conjunto(FORMULARIO) }] as const),
  ...'area base basefont br col command embed frame img isindex keygen link meta param source track wbr'.split(' ').map((t) => [t, { vacio: true }] as const),
  ['hr', { cierra: conjunto('p'), vacio: true }],
  ['input', { cierra: conjunto(FORMULARIO), vacio: true }],
  ['textarea', { cierra: conjunto(FORMULARIO), crudo: cierreDe('textarea') }],
  ['title', { crudo: cierreDe('title') }],
  ['xmp', { crudo: cierreDe('xmp') }],
  // Guiones, estilos y restos de Word no son texto de la página: dejan un espacio en su sitio.
  ['script', { crudo: cierreDe('script'), ajeno: cierreDe('script', '>') }],
  ['style', { crudo: cierreDe('style'), ajeno: cierreDe('style', '>') }],
  ['xml', { ajeno: cierreDe('xml', '>') }],
  ['o:p', { ajeno: cierreDe('o:p', '>') }],
  ['tr', { cierra: conjunto('tr th td') }],
  ['th', { cierra: conjunto('th') }],
  ['td', { cierra: conjunto('thead th td') }],
  ['body', { cierra: conjunto('head link script') }],
  ['li', { cierra: conjunto('li') }],
  ['option', { cierra: conjunto('option') }],
  ['optgroup', { cierra: conjunto('optgroup option') }],
  ['dd', { cierra: conjunto('dd dt') }],
  ['dt', { cierra: conjunto('dd dt') }],
  ['rt', { cierra: conjunto('rt rp') }],
  ['rp', { cierra: conjunto('rt rp') }],
  ['tbody', { cierra: conjunto('thead tbody') }],
  ['tfoot', { cierra: conjunto('thead tbody') }],
])
// Los rangos con algún carácter que NFC cambia; sin ellos no hace falta normalizar.
// oxlint-disable-next-line no-misleading-character-class -- son rangos de combinantes, no una letra con su tilde
const DESCOMPUESTO = /[\u0300-\u036f\u0374-\u1fff\u2000\u2001\u20d0-\u20ff\u2126\u212a\u212b\u2329\u232a\u2adc\u3000-\udbff\uf900-\ufaff\ufb1d-\ufb4f]/
const BARRA = 47
const esLetra = (c: number): boolean => (c >= 97 && c <= 122) || (c >= 65 && c <= 90)

// Con expresiones y no letra a letra: el árbol del Decreto 1625 se arma un 18 % antes (2026-12-21).
// Los caracteres de control separan atributos igual que el espacio.
// oxlint-disable-next-line no-control-regex -- es el rango de «hasta el espacio»
const NOMBRE = /[^\x00- />]*/y
function finDeNombre(html: string, desde: number): number {
  NOMBRE.lastIndex = desde
  NOMBRE.test(html)
  return NOMBRE.lastIndex
}

// Un «>» dentro de un valor entre comillas no cierra la etiqueta.
// oxlint-disable-next-line no-control-regex -- es el rango de «hasta el espacio»
const HASTA_EL_CIERRE = /[^>=]*(?:=(?:[\x00- ]*(?:"[^"]*"|'[^']*')|(?![\x00- ]*["']))[^>=]*)*>/y
function finDeEtiqueta(html: string, desde: number): number {
  HASTA_EL_CIERRE.lastIndex = desde
  return HASTA_EL_CIERRE.test(html) ? HASTA_EL_CIERRE.lastIndex - 1 : -1
}

// El orden es el del documento, así que basta una pasada desde el final para saber dónde acaba cada elemento.
function acotar(raiz: Elemento): Elemento {
  const { elementos } = raiz.pagina
  for (let i = elementos.length - 1; i > 0; i--) {
    const e = elementos[i]!
    if (e.padre && e.padre.hasta < e.hasta) e.padre.hasta = e.hasta
  }
  return raiz
}

function buscarDesde(patron: RegExp, html: string, desde: number): RegExpExecArray | null {
  patron.lastIndex = desde
  return patron.exec(html)
}

/** Arma el árbol de una página, con el mismo tratamiento de etiquetas sin cerrar que htmlparser2 (medido contra 296 páginas de portales). O(n). */
class Lectura {
  readonly raiz: Elemento
  readonly #html: string
  readonly #componer: boolean
  #actual: Elemento

  constructor(html: string) {
    this.raiz = this.#actual = new Elemento(null, '#documento', '', -1, new Pagina(html))
    this.#html = html
    this.#componer = DESCOMPUESTO.test(html)
  }

  #texto(desde: number, hasta: number, decodificar = true): void {
    if (hasta <= desde) return
    const crudo = this.#html.slice(desde, hasta)
    const t = this.#componer ? crudo.normalize('NFC') : crudo
    this.#actual.anadir(decodificar && t.includes('&') ? decodeHTML(t) : t)
  }

  #abrir(nombre: string, crudo: string, inicio: number): void {
    const regla = REGLAS.get(nombre)
    // El navegador cierra el <p> abierto al llegar un <li>: sin eso la Constitución de 1886 perdía la numeración (medido el 2026-12-29).
    if (nombre === 'li') while (this.#actual.nombre === 'p' && DE_LISTA.has(this.#actual.padre!.nombre)) this.#actual = this.#actual.padre!
    while (regla?.cierra?.has(this.#actual.nombre)) this.#actual = this.#actual.padre!
    const nuevo = new Elemento(this.#actual, nombre, crudo, inicio)
    this.#actual.anadir(nuevo)
    if (!regla?.vacio) this.#actual = nuevo
  }

  #cerrar(nombre: string, inicio: number): void {
    if (nombre === 'br') return void this.#actual.anadir(new Elemento(this.#actual, 'br', '', inicio))
    let e: Elemento | null = this.#actual
    while (e && e.nombre !== nombre) e = e.padre
    if (e) this.#actual = e.padre!
    else if (nombre === 'p') {
      this.#abrir('p', '', inicio)
      this.#actual = this.#actual.padre!
    }
  }

  #estaEnSvg(): boolean {
    for (let e: Elemento | null = this.#actual; e; e = e.padre) if (e.nombre === 'svg' || e.nombre === 'math') return true
    return false
  }

  // Un cierre, un comentario o una declaración: devuelve dónde sigue la página.
  #cierreOMarca(corte: number): number {
    const html = this.#html
    if (html.charCodeAt(corte + 1) === BARRA) {
      if (esLetra(html.charCodeAt(corte + 2))) this.#cerrar(html.slice(corte + 2, finDeNombre(html, corte + 2)).toLowerCase(), corte)
    }
    const marca = html.startsWith('<!--', corte) ? '-->' : html.startsWith('<![CDATA[', corte) ? ']]>' : '>'
    const fin = html.indexOf(marca, corte + (marca === '-->' ? 4 : 2))
    if (fin >= 0 && marca === '-->') this.#actual.anadir(ESPACIO)
    return fin < 0 ? html.length : fin + marca.length
  }

  // Una etiqueta de apertura: devuelve dónde sigue la página, o -1 si la etiqueta no acaba.
  #apertura(corte: number): number {
    const html = this.#html
    const finNombre = finDeNombre(html, corte + 1)
    const nombre = html.slice(corte + 1, finNombre).toLowerCase()
    const regla = REGLAS.get(nombre)
    const ajeno = regla?.ajeno && buscarDesde(regla.ajeno, html, finNombre)
    if (ajeno) {
      this.#actual.anadir(ESPACIO)
      return ajeno.index + ajeno[0].length
    }
    const fin = finDeEtiqueta(html, finNombre)
    if (fin < 0) return -1
    this.#abrir(nombre, fin > finNombre ? html.slice(finNombre, fin) : '', corte)
    if (html.charCodeAt(fin - 1) === BARRA && this.#actual.nombre === nombre && this.#estaEnSvg()) this.#actual = this.#actual.padre!
    else if (regla?.crudo) {
      const cierre = buscarDesde(regla.crudo, html, fin + 1)?.index ?? html.length
      this.#texto(fin + 1, cierre, nombre === 'title')
      return cierre
    }
    return fin + 1
  }

  leer(): Elemento {
    const html = this.#html
    let i = 0
    for (let corte = html.indexOf('<'); corte >= 0; corte = html.indexOf('<', corte)) {
      const c = html.charCodeAt(corte + 1)
      if (!esLetra(c) && c !== BARRA && c !== 33 && c !== 63) {
        corte++
        continue
      }
      this.#texto(i, corte)
      i = corte = esLetra(c) ? this.#apertura(corte) : this.#cierreOMarca(corte)
      if (i < 0) return acotar(this.raiz)
    }
    this.#texto(i, html.length)
    return acotar(this.raiz)
  }
}

export const parsear = (html: string): Elemento => new Lectura(html).leer()
