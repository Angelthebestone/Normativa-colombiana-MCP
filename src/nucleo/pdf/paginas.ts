/**
 * Árbol de páginas (ISO 32000-1, §7.7.3): hereda /Resources y /MediaBox de los
 * nodos /Pages y devuelve las páginas en el orden del documento.
 */
import type { DocumentoPdf } from './documento.ts'
import { PdfIlegibleError } from './errores.ts'
import { arregloDe, campo, dictDe, type PdfDiccionario } from './tipos.ts'

export type PaginaPdf = {
  readonly num: number
  readonly dict: PdfDiccionario
  readonly recursos: PdfDiccionario | undefined
  readonly caja: readonly [number, number, number, number]
}

const MAXIMO_PROFUNDIDAD = 64
const MAXIMO_PAGINAS = 100_000

export function paginasDe(doc: DocumentoPdf, catalogo: PdfDiccionario): PaginaPdf[] {
  const raiz = doc.dictDe(campo(catalogo, 'Pages'))
  if (!raiz) throw new PdfIlegibleError('el catálogo no tiene /Pages: no hay páginas que leer')
  const salida: PaginaPdf[] = []
  recorrer(doc, raiz, undefined, undefined, salida, new Set(), 0)
  return salida
}

function recorrer(
  doc: DocumentoPdf,
  nodo: PdfDiccionario,
  recursos: PdfDiccionario | undefined,
  caja: readonly [number, number, number, number] | undefined,
  salida: PaginaPdf[],
  visitados: Set<number>,
  profundidad: number,
): void {
  if (salida.length > MAXIMO_PAGINAS) throw new PdfIlegibleError('el árbol de páginas declara más de 100.000 páginas')
  if (profundidad > MAXIMO_PROFUNDIDAD) throw new PdfIlegibleError('el árbol de páginas supera 64 niveles')
  const propios = doc.dictDe(campo(nodo, 'Resources')) ?? recursos
  const cajaPropia = cajaDe(nodo) ?? caja
  const hijos = arregloDe(campo(nodo, 'Kids'))
  if (!hijos.length) {
    salida.push({ num: salida.length + 1, dict: nodo, recursos: propios, caja: cajaPropia ?? [0, 0, 612, 792] })
    return
  }
  for (const hijo of hijos) {
    const num = hijo.clase === 'referencia' ? hijo.num : -1
    if (num >= 0 && visitados.has(num)) continue
    if (num >= 0) visitados.add(num)
    const dict = doc.dictDe(hijo)
    if (dict) recorrer(doc, dict, propios, cajaPropia, salida, visitados, profundidad + 1)
  }
}

function cajaDe(nodo: PdfDiccionario): readonly [number, number, number, number] | undefined {
  const caja = campo(nodo, 'MediaBox')
  if (caja?.clase !== 'arreglo') return undefined
  const valores = caja.items.map((x) => (x.clase === 'numero' ? x.valor : Number.NaN))
  if (valores.length < 4) return undefined
  const [a, b, c, d] = valores
  if (a === undefined || b === undefined || c === undefined || d === undefined) return undefined
  if (![a, b, c, d].every(Number.isFinite)) return undefined
  return [a, b, c, d]
}

export { dictDe }
