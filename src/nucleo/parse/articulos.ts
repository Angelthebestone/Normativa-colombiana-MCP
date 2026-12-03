/**
 * true si lo que precede a un encabezado lo anuncia como texto citado. El
 * anuncio puede cerrar en dos puntos ("…quedará así:") o en punto ("…el cual
 * quedará así."): la Ley 2418 de 2024 anuncia con punto sus seis artículos que
 * transcriben, y sin aceptarlo `articulo()` devolvía solo el anuncio, sin el
 * articulado transcrito (medido el 2026-09-28 contra el portal).
 *
 * Los dos puntos solos no bastan: la frase que los lleva tiene que hablar de
 * una disposición o de cambiarla. «DECRETA:» y el cierre de una enumeración
 * («…a cargo de la Ministra o Ministro de Igualdad y Equidad:») no anuncian
 * nada, y tomarlos por anuncio borraba del índice los artículos 1 y 11 de la
 * Ley 2281 de 2023 tal como la sirve SUIN (medido el 2026-10-14).
 */
export const abreBloqueCitado = (previo: string): boolean => {
  const t = previo.trimEnd()
  if (/quedar[áa]n? as[íi]\.$/.test(t)) return true
  if (!t.endsWith(':')) return false
  // El rótulo del propio artículo («ARTÍCULO 10. DIRECCIÓN…») no cuenta como mención de un artículo.
  const frase = t.slice(t.lastIndexOf('\n') + 1).replace(/^\s*ART[IÍ]CULO\s*\d[\d.]*[°º]?\.?/i, '')
  return /\b(?:art[íi]culos?|incisos?|par[áa]grafos?|numerales?|literal(?:es)?|qued|as[íi]\s*:|modific|adici|sustitu|subrog|reempl|t[ée]rminos)/i.test(frase)
}

/**
 * Números que un encabezado de sustitución anuncia: "Los artículos 217 y 218
 * del Código Civil quedarán así:" → {217, 218}. Sirve para no cortar el
 * artículo en medio del bloque que transcribe.
 */
// El número de un artículo: 217, 2.2.1.3.1, 771-5, 217A.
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
