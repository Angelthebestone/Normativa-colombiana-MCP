import { Elemento, parsear } from './arbol.ts'
import { conMarca, marcasDe } from './lista.ts'
import { casa, descendientes } from './selector.ts'

export type { Elemento } from './arbol.ts'

const BLOQUES = new Set('p div br tr li h1 h2 h3 h4 h5 h6 table blockquote'.split(' '))

const CELDAS = new Set(['td', 'th'])

function textoDeNodo(e: Elemento, salto: string): string {
  let t = ''
  const marcas = e.nombre === 'ol' && salto.includes('\n') ? marcasDe(e) : undefined
  for (const h of e.hijos) {
    if (typeof h === 'string') t += h
    else {
      const fila = h.nombre === 'tr' && salto.includes('\n') ? filaDeDatos(h, salto) : undefined
      if (fila !== undefined) {
        t += fila + salto
        continue
      }
      // Dos celdas de una fila sin salto entre ellas quedarían pegadas: «42,0016.000,00».
      if (salto && CELDAS.has(h.nombre) && /\S[ \t\u00a0]*$/.test(t)) t = `${t.trimEnd()}${t.trimEnd().endsWith(':') ? ' ' : ' | '}`
      // Una lista pegada a un texto en línea empezaría su primer número en ese mismo renglón.
      if (h.nombre === 'ol' && salto.includes('\n') && /[^\s][ \t\u00a0]*$/.test(t)) t += '\n'
      const marca = marcas?.get(h)
      t += marca ? conMarca(marca, textoDeNodo(h, salto)) : textoDeNodo(h, salto)
      if (salto && BLOQUES.has(h.nombre)) t += h.nombre === 'br' ? '\n' : salto
    }
  }
  return t
}

const CELDA_DE_DATOS_MAXIMA = 1_000
const ABRE_ARTICULO = /^["“«]?ART[IÍ]CULO\s+\d/i
// Una fila por renglón: el <p> de cada celda no parte la tabla, y la celda vacía intermedia se conserva (D. 1076, medido el 2026-12-29).
// Una tabla de maquetación (una sola celda, o una celda con el documento entero) no es una fila de datos: devuelve undefined.
function filaDeDatos(tr: Elemento, salto: string): string | undefined {
  const celdas = tr.hijos.filter((h): h is Elemento => typeof h !== 'string' && CELDAS.has(h.nombre))
  if (celdas.length < 2) return undefined
  // Se mide el texto plano antes de formatearlo: hacerlo después repetía el trabajo en cada nivel de anidamiento.
  if (celdas.map((c) => textoDeNodo(c, '').trim()).some((t) => t.length > CELDA_DE_DATOS_MAXIMA || ABRE_ARTICULO.test(t))) return undefined
  return celdas.map((c) => textoDeNodo(c, salto).replace(/\s+/g, ' ').trim()).join(' | ')
}

const unicos = (xs: Elemento[]): Elemento[] => (xs.length > 1 ? [...new Set(xs)] : xs)
const hermano = (e: Elemento, paso: 1 | -1): Elemento | undefined => {
  const hijos = e.padre?.hijos ?? []
  for (let i = hijos.indexOf(e) + paso; i >= 0 && i < hijos.length; i += paso) {
    const h = hijos[i]
    if (h instanceof Elemento && !h.suelto) return h
  }
  return undefined
}

export class Nodo {
  readonly #elementos: ReadonlyArray<Elemento>
  constructor(elementos: ReadonlyArray<Elemento>) {
    this.#elementos = elementos
  }

  get nombre(): string {
    return this.#elementos[0]?.nombre ?? ''
  }

  get length(): number {
    return this.#elementos.length
  }

  cada(paso: (n: Nodo) => void): void {
    for (const e of this.#elementos) paso(new Nodo([e]))
  }

  /** Lo que devuelve `leer` para cada elemento, sin los `undefined` ni los `null`. */
  mapa<T>(leer: (n: Nodo, i: number) => T | null | undefined): T[] {
    return this.#elementos.map((e, i) => leer(new Nodo([e]), i)).filter((x): x is Awaited<T> & T => x !== null && x !== undefined)
  }

  #cada(paso: (e: Elemento) => ReadonlyArray<Elemento | null | undefined>): Nodo {
    return new Nodo(unicos(this.#elementos.flatMap(paso).filter((e) => e instanceof Elemento)))
  }

  find(selector: string): Nodo {
    const [unico] = this.#elementos
    return this.length === 1 && unico ? new Nodo(descendientes(unico, selector)) : this.#cada((e) => descendientes(e, selector))
  }

  children(selector = '*'): Nodo {
    return this.#cada((e) => e.hijos.filter((h) => h instanceof Elemento && !h.suelto && casa(h, selector)) as Elemento[])
  }

  parent(): Nodo {
    return this.#cada((e) => (e.padre?.padre ? [e.padre] : []))
  }

  next(selector = '*'): Nodo {
    return this.#cada((e) => [hermano(e, 1)]).filter(selector)
  }

  prev(selector = '*'): Nodo {
    return this.#cada((e) => [hermano(e, -1)]).filter(selector)
  }

  has(selector: string): Nodo {
    return this.filter((n) => n.find(selector).length > 0)
  }

  is(selector: string): boolean {
    return this.#elementos.some((e) => casa(e, selector))
  }

  eq(i: number): Nodo {
    return new Nodo(this.#elementos.slice(i, i + 1 || undefined))
  }

  first(): Nodo {
    return this.eq(0)
  }

  last(): Nodo {
    return this.eq(-1)
  }

  /** Si el primer elemento de `otro` está dentro del primero de este. */
  contiene(otro: Nodo): boolean {
    const [fuera, dentro] = [this.#elementos[0], otro.#elementos[0]]
    return fuera !== undefined && dentro !== undefined && dentro.orden > fuera.orden && dentro.orden < fuera.hasta
  }

  closest(selector: string): Nodo {
    return this.#cada((e) => {
      let x: Elemento | null = e
      while (x && !casa(x, selector)) x = x.padre
      return [x]
    })
  }

  filter(criterio: string | ((n: Nodo) => boolean)): Nodo {
    return new Nodo(this.#elementos.filter((e) => (typeof criterio === 'string' ? casa(e, criterio) : criterio(new Nodo([e])))))
  }

  attr(nombre: string): string | undefined {
    return this.#elementos[0]?.atributo(nombre)
  }

  text(): string {
    return this.#elementos.map((e) => textoDeNodo(e, '')).join('')
  }

  /** El texto del primer elemento con un salto de línea tras cada bloque. */
  textoConSaltos(salto = '\n'): string {
    return this.#elementos[0] ? textoDeNodo(this.#elementos[0], salto) : ''
  }

  /** Cambia cada elemento por un texto; sin texto, lo quita. */
  reemplazar(texto = ''): void {
    for (const e of this.#elementos) e.volverTexto(texto)
  }

  insertar(texto: string, donde: 'dentro' | 'detras'): void {
    for (const e of this.#elementos) {
      if (donde === 'dentro') e.hijos.unshift(texto)
      else e.padre?.hijos.splice(e.padre.hijos.indexOf(e) + 1, 0, texto)
    }
  }
}

/** @example leerHtml('<p>Ley 100</p>').find('p').text() // 'Ley 100' */
export const leerHtml = (html: string): Nodo => new Nodo([parsear(html)])
