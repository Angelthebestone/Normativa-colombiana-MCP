// Medido 2026-09-28 y 2026-10-14: anuncia con punto (Ley 2418/2024) y DECRETA:/enumeración no cierran (Ley 2281/2023).
export const abreBloqueCitado = (previo: string): boolean => {
  const t = previo.trimEnd()
  if (/quedar[áa]n? as[íi]\.$/.test(t)) return true
  if (!t.endsWith(':')) return false
  // El rótulo del propio artículo («ARTÍCULO 10. DIRECCIÓN…») no cuenta como mención de un artículo.
  const frase = t.slice(t.lastIndexOf('\n') + 1).replace(/^\s*ART[IÍ]CULO\s*\d[\d.]*[°º]?\.?/i, '')
  return /\b(?:art[íi]culos?|incisos?|par[áa]grafos?|numerales?|literal(?:es)?|qued|as[íi]\s*:|modific|adici|sustitu|subrog|reempl|t[ée]rminos)/i.test(frase)
}

export const NUM_ARTICULO = String.raw`[\d.]+(?:-\d+)?[A-Za-z]?`
const RE_ANUNCIADOS = new RegExp(
  String.raw`\bart[íi]culos?\s+((?:${NUM_ARTICULO})(?:\s*(?:,|y|e)\s*${NUM_ARTICULO})*)`,
  'gi',
)
const RE_NUM_SUELTO = new RegExp(NUM_ARTICULO, 'g')

export function articulosAnunciados(intro: string): Set<string> {
  const nums = new Set<string>()
  for (const m of intro.matchAll(RE_ANUNCIADOS))
    for (const n of m[1]!.match(RE_NUM_SUELTO) ?? []) nums.add(n.replace(/\.$/, ''))
  return nums
}
