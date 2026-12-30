import type { DocumentoPdf } from '../documento.ts'
import type { Diccionario } from '../tipos.ts'
import { cargarFuente } from './fuente.ts'

type Letras = ReadonlyMap<number, string>
/** La letra de un código que su fuente no declara, si las demás fuentes del documento coinciden en ella. */
export type Deducir = (fuente: Diccionario, codigo: number) => string | undefined

const CODIGOS = 256
// Con vecinos más lejanos el consenso empieza a fallar: 3 de 28.771 letras tapadas a propósito, y 0 de 25.183 con este radio (Gaceta 1343 de 2026, medido el 2026-12-30).
const RADIO = 4
const VOTOS_MINIMOS = 2

function letrasDe(doc: DocumentoPdf, fuente: Diccionario): Letras {
  const { glifos } = cargarFuente(doc, fuente)
  const declaradas = Array.from({ length: CODIGOS }, (_, c) => [c, glifos(Uint8Array.of(c))[0]?.unicode] as const)
  return new Map(declaradas.filter((l): l is readonly [number, string] => Boolean(l[1]?.trim())))
}

function vecina(letras: Letras, codigo: number, paso: 1 | -1): number | undefined {
  for (let d = 1; d <= RADIO; d++) if (letras.has(codigo + d * paso)) return codigo + d * paso
  return undefined
}

/** Acrobat rehace las páginas pegadas como imagen con fuentes Type3 que numeran igual las mismas letras y a veces callan alguna. O(fuentes) por código que falta. */
export function letrasPorConsenso(doc: DocumentoPdf): Deducir {
  const fuentes = new Map<Diccionario, Letras>()
  for (const pagina of doc.paginas) {
    for (const ref of doc.dict(pagina.recursos?.get('Font'))?.values() ?? []) {
      const fuente = doc.dict(ref)
      if (fuente && !fuentes.has(fuente) && doc.nombre(fuente, 'Subtype') === 'Type3') fuentes.set(fuente, letrasDe(doc, fuente))
    }
  }
  return (fuente, codigo) => {
    const propias = fuentes.get(fuente)
    const [antes, despues] = propias ? [vecina(propias, codigo, -1), vecina(propias, codigo, 1)] : []
    if (!propias || antes === undefined || despues === undefined) return undefined
    const votos = [...fuentes.values()].flatMap((l) => (l.has(codigo) && l.get(antes) === propias.get(antes) && l.get(despues) === propias.get(despues) ? [l.get(codigo)!] : []))
    return votos.length >= VOTOS_MINIMOS && new Set(votos).size === 1 ? votos[0] : undefined
  }
}
