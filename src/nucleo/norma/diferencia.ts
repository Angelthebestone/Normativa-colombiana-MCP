import { ArgumentoInvalidoError } from '../parse/errores.ts'

export type Cambio =
  | { readonly clase: 'cambiado'; readonly texto: string }
  | { readonly clase: 'soloEnA'; readonly texto: string }
  | { readonly clase: 'soloEnB'; readonly texto: string }

export type Diferencia = { readonly iguales: number; readonly cambios: ReadonlyArray<Cambio> }

type Operacion = { readonly clase: 'igual' | 'borra' | 'agrega'; readonly i: number; readonly j: number }

// La tabla de subsecuencia común es O(n·m) en tiempo y en memoria (un Uint32 por celda: 1.000.000 celdas son 4 MB).
const MAXIMO_CELDAS = 1_000_000
// Criterio de diseño: un párrafo es «el mismo, cambiado» si conserva al menos la mitad de sus palabras.
const PARECIDO_MINIMO = 0.5

const palabrasDe = (texto: string): string[] => texto.split(/\s+/).filter(Boolean)

const parrafosDe = (texto: string): string[] =>
  texto
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)

// Subsecuencia común más larga: lo que está en ella se conserva; lo demás de `a` se borra y lo demás de `b` se agrega.
function operaciones(a: ReadonlyArray<string>, b: ReadonlyArray<string>): Operacion[] | null {
  const ancho = b.length + 1
  if ((a.length + 1) * ancho > MAXIMO_CELDAS) return null
  const tabla = new Uint32Array((a.length + 1) * ancho)
  const celda = (i: number, j: number): number => tabla[i * ancho + j] ?? 0
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      tabla[i * ancho + j] = a[i] === b[j] ? celda(i + 1, j + 1) + 1 : Math.max(celda(i + 1, j), celda(i, j + 1))
    }
  }
  const ops: Operacion[] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) ops.push({ clase: 'igual', i: i++, j: j++ })
    else if (celda(i + 1, j) >= celda(i, j + 1)) ops.push({ clase: 'borra', i: i++, j })
    else ops.push({ clase: 'agrega', i, j: j++ })
  }
  while (i < a.length) ops.push({ clase: 'borra', i: i++, j })
  while (j < b.length) ops.push({ clase: 'agrega', i, j: j++ })
  return ops
}

type Grupo = { readonly clase: Operacion['clase']; readonly palabras: string[] }

const escrito = (g: Grupo): string => {
  const texto = g.palabras.join(' ')
  return g.clase === 'igual' ? texto : g.clase === 'borra' ? `[-${texto}-]` : `{+${texto}+}`
}

// Un párrafo cambiado se muestra palabra por palabra: [-lo que sale-] {+lo que entra+}; null si ya no es el mismo párrafo.
function cambioDePalabras(de: string, a: string): { marcado: string; parecido: number } | null {
  const A = palabrasDe(de)
  const B = palabrasDe(a)
  const ops = operaciones(A, B)
  if (!ops) return null
  const parecido = ops.filter((o) => o.clase === 'igual').length / Math.max(A.length, B.length, 1)
  if (parecido < PARECIDO_MINIMO) return null
  const grupos: Grupo[] = []
  for (const o of ops) {
    const palabra = (o.clase === 'agrega' ? B[o.j] : A[o.i]) ?? ''
    const ultimo = grupos.at(-1)
    if (ultimo?.clase === o.clase) ultimo.palabras.push(palabra)
    else grupos.push({ clase: o.clase, palabras: [palabra] })
  }
  return { marcado: grupos.map(escrito).join(' '), parecido }
}

type Pareja = { readonly k: number; readonly marcado: string; readonly parecido: number }

function mejorPareja(viejo: string, libres: ReadonlyMap<number, string>): Pareja | undefined {
  let mejor: Pareja | undefined
  for (const [k, nuevo] of libres) {
    const c = cambioDePalabras(viejo, nuevo)
    if (c && c.parecido > (mejor?.parecido ?? 0)) mejor = { k, ...c }
  }
  return mejor
}

// Dentro de un tramo sin párrafos iguales, cada párrafo borrado se empareja con el agregado que más se le parece.
function parejas(borrados: ReadonlyArray<string>, agregados: ReadonlyArray<string>): Cambio[] {
  const libres = new Map(agregados.map((texto, k) => [k, texto] as const))
  const cambiados: Cambio[] = []
  const soloEnA: Cambio[] = []
  for (const viejo of borrados) {
    const mejor = mejorPareja(viejo, libres)
    if (!mejor) soloEnA.push({ clase: 'soloEnA', texto: viejo })
    else {
      libres.delete(mejor.k)
      cambiados.push({ clase: 'cambiado', texto: mejor.marcado })
    }
  }
  const soloEnB = [...libres.values()].map((texto): Cambio => ({ clase: 'soloEnB', texto }))
  return [...cambiados, ...soloEnA, ...soloEnB]
}

/** Qué cambia entre dos textos, por párrafo y, dentro de un párrafo cambiado, por palabra. Es literal: no interpreta el sentido. */
export function diferenciaDeTextos(a: string, b: string): Diferencia {
  const A = parrafosDe(a)
  const B = parrafosDe(b)
  const ops = operaciones(A, B)
  if (!ops) {
    throw new ArgumentoInvalidoError(
      `Los textos tienen ${A.length} y ${B.length} párrafos: son demasiados para compararlos de una vez. Compara partes más cortas.`,
    )
  }
  let iguales = 0
  const cambios: Cambio[] = []
  let borrados: string[] = []
  let agregados: string[] = []
  const cerrarTramo = (): void => {
    cambios.push(...parejas(borrados, agregados))
    borrados = []
    agregados = []
  }
  for (const o of ops) {
    if (o.clase === 'igual') {
      cerrarTramo()
      iguales += 1
    } else if (o.clase === 'borra') borrados.push(A[o.i] ?? '')
    else agregados.push(B[o.j] ?? '')
  }
  cerrarTramo()
  return { iguales, cambios }
}
