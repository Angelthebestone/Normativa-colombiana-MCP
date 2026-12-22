import type { Elemento } from './arbol.ts'

type Prueba = (e: Elemento) => boolean
type Paso = { readonly prueba: Prueba; readonly directo: boolean; readonly etiqueta?: string; readonly id?: string; readonly literales: ReadonlyArray<string> }

// Lo que un atributo nunca escribe con entidades: si la página no lo trae, el selector no casa con nada.
const LITERAL = /[\w-]{3,}/

// En un tramo corto cuesta menos probar cada elemento que consultar el índice de la página.
const TRAMO_CORTO = 64

const PIEZA = /\*|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:([*^$~]?=)(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]|:(not|has)\(((?:[^()]|\([^()]*\))*)\)|([a-zA-Z][\w-]*)/y

const COMPARA: Readonly<Record<string, (v: string, esperado: string) => boolean>> = {
  '=': (v, x) => v === x,
  '^=': (v, x) => v.startsWith(x),
  '$=': (v, x) => v.endsWith(x),
  '*=': (v, x) => v.includes(x),
  '~=': (v, x) => v.split(/\s+/).includes(x),
}

function pruebaDe(m: RegExpExecArray): Prueba {
  const [, id, clase, atributo, operador, comillas, simples, suelto, pseudo, dentro, etiqueta] = m
  if (etiqueta) {
    const nombre = etiqueta.toLowerCase()
    return (e) => e.nombre === nombre
  }
  if (id) return (e) => e.puedeTraer(id) && e.atributo('id') === id
  if (clase) {
    return (e) => {
      const v = e.puedeTraer(clase) ? e.atributo('class') : undefined
      return v !== undefined && v.includes(clase) && (v === clase || v.split(/\s+/).includes(clase))
    }
  }
  if (atributo && operador) {
    const esperado = comillas ?? simples ?? suelto ?? ''
    const nombre = atributo.toLowerCase()
    const compara = COMPARA[operador]!
    return (e) => {
      const v = esperado && e.puedeTraer(esperado) ? e.atributo(nombre) : undefined
      return v !== undefined && compara(v, esperado)
    }
  }
  if (atributo) return (e) => e.atributo(atributo.toLowerCase()) !== undefined
  if (pseudo === 'not') return (e) => !casa(e, dentro!)
  if (pseudo === 'has') return (e) => descendientes(e, dentro!).length > 0
  return () => true
}

function compilarUno(texto: string): ReadonlyArray<Paso> {
  const pasos: Paso[] = []
  let i = 0
  let directo = false
  while (i < texto.length) {
    const pruebas: Prueba[] = []
    let etiqueta: string | undefined
    let id: string | undefined
    const literales: string[] = []
    PIEZA.lastIndex = i
    for (let m = PIEZA.exec(texto); m; m = PIEZA.exec(texto)) {
      pruebas.push(pruebaDe(m))
      id ??= m[1]
      literales.push(...(LITERAL.exec(m[1] ?? m[2] ?? m[5] ?? m[6] ?? m[7] ?? '') ?? []))
      etiqueta ??= m[11]?.toLowerCase()
      i = PIEZA.lastIndex
    }
    if (!pruebas.length) throw new Error(`selector no admitido: ${texto}`)
    pasos.unshift({ prueba: pruebas.length === 1 ? pruebas[0]! : (e) => pruebas.every((p) => p(e)), directo, etiqueta, id, literales })
    const combinador = /^\s*(>?)\s*/.exec(texto.slice(i))!
    directo = combinador[1] === '>'
    i += combinador[0].length
  }
  return pasos
}

const compilados = new Map<string, ReadonlyArray<ReadonlyArray<Paso>>>()

function compilar(selector: string): ReadonlyArray<ReadonlyArray<Paso>> {
  let c = compilados.get(selector)
  if (!c) {
    c = selector.split(/,(?![^[(]*[\])])/).map((s) => compilarUno(s.trim()))
    if (compilados.size < 500) compilados.set(selector, c)
  }
  return c
}

function casaPasos(e: Elemento, pasos: ReadonlyArray<Paso>, k = 0): boolean {
  if (!pasos[k]!.prueba(e)) return false
  if (k === pasos.length - 1) return true
  for (let p = e.padre; p; p = p.padre) {
    if (casaPasos(p, pasos, k + 1)) return true
    if (pasos[k]!.directo) return false
  }
  return false
}

export const casa = (e: Elemento, selector: string): boolean => compilar(selector).some((pasos) => casaPasos(e, pasos))

function candidatos({ pagina, orden, hasta }: Elemento, { etiqueta, literales }: Paso): ReadonlyArray<Elemento> {
  const [literal] = literales
  const indice = hasta - orden < TRAMO_CORTO ? undefined : literal ? pagina.conLiteral(literal) : etiqueta ? pagina.conNombre(etiqueta) : undefined
  if (!indice) return pagina.elementos.slice(orden + 1, hasta)
  return orden ? indice.filter((e) => e.orden > orden && e.orden < hasta) : indice
}

// «#id p»: solo pueden casar los que están dentro de ese id, y así no se sube por los padres de cada uno.
function dentroDeSuId(raiz: Elemento, pasos: ReadonlyArray<Paso>): ReadonlyArray<Elemento> {
  const contenedor = pasos.slice(1).find((p) => p.id && p.literales.length)
  const elegidos = candidatos(raiz, pasos[0]!)
  if (!contenedor || elegidos.length < TRAMO_CORTO) return elegidos
  const contenedores = raiz.pagina.conLiteral(contenedor.literales[0]!).filter(contenedor.prueba)
  return elegidos.filter((e) => contenedores.some((c) => e.orden > c.orden && e.orden < c.hasta))
}

/** Los descendientes que casan, en el orden del documento. O(nodos del subárbol). */
export function descendientes(raiz: Elemento, selector: string): Elemento[] {
  const hallados = compilar(selector).map((pasos) => dentroDeSuId(raiz, pasos).filter((e) => !e.suelto && casaPasos(e, pasos)))
  return hallados.length === 1 ? hallados[0]! : [...new Set(hallados.flat())].sort((a, b) => a.orden - b.orden)
}
