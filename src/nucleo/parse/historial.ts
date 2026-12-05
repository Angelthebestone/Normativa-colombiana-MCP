export type Cambio = {
  accion: string
  norma: string
  anio: string
  articulo: string
  literal: string
}

// Medido el 2026-09-28: «Decreto Nacional» es corriente en notas; sin admitirla quedaban sin año.
const NORMA_CITADA =
  /\b(Ley|Decreto(?:\s+(?:Ley|Nacional))?|Resoluci[óo]n|Acuerdo|Circular|Acto\s+Legislativo)\s+(\d[\d.]*)\s+de\s+(\d{4})/i
const SENTENCIA_CITADA = /\b((?:C|T|SU|A)-\s?\d{1,4})\b/i

// Activa y control exigen norma/sentencia para no capturar prosa del articulado (p. ej. art. 6 Ley 1221/2008).
const FORMAS = [
  {
    re: /(Modificad[oa]|Adicionad[oa]|Derogad[oa]|Sustituid[oa]|Subrogad[oa]|Compilad[oa]|Corregid[oa]|Reglamentad[oa])\s+por\s+([^\n)]{0,160})/gi,
    exigeReferencia: false,
  },
  { re: /\(\s*(Adiciona|Modifica|Deroga|Sustituye|Subroga|Corrige)\b([^)\n]{0,160})\)/gi, exigeReferencia: true },
  { re: /(Declarad[oa]s?)\b([^\n]{0,160})/gi, exigeReferencia: true },
] as const

const PARTICIPIO: Record<string, string> = {
  adiciona: 'adicionado',
  modifica: 'modificado',
  deroga: 'derogado',
  sustituye: 'sustituido',
  subroga: 'subrogado',
  corrige: 'corregido',
}

export function historial(texto: string): Cambio[] {
  const cambios: (Cambio & { pos: number })[] = []
  const vistos = new Set<string>()

  for (const { re, exigeReferencia } of FORMAS) {
    for (const m of texto.matchAll(re)) {
      const detalle = m[2] ?? ''
      const norma = detalle.match(NORMA_CITADA)
      const sentencia = detalle.match(SENTENCIA_CITADA)
      if (exigeReferencia && !norma && !sentencia) continue
      // Prosa que transcribe otro artículo («modificado por…, el cual quedará así:») describe otra norma.
      if (!exigeReferencia && /\bqued(?:ar[áa]|a)\s+as[ií]/i.test(m[0])) continue

      const literal =
        m[0].replace(/\s+/g, ' ').trim().replace(/[,.;]$/, '') + (detalle.length >= 160 ? '…' : '')
      if (vistos.has(literal)) continue // el portal repite la misma nota en varios apartes
      vistos.add(literal)

      const verbo = (m[1] ?? '').toLowerCase()
      cambios.push({
        pos: m.index,
        accion: PARTICIPIO[verbo] ?? verbo.replace(/a$/, 'o'),
        norma: norma ? `${norma[1]} ${norma[2]}` : sentencia ? `Sentencia ${sentencia[1]}` : '',
        anio: norma?.[3] ?? (sentencia ? (detalle.match(/\b((?:19|20)\d{2})\b(?![\s\S]*\b(?:19|20)\d{2}\b)/)?.[1] ?? '') : ''),
        articulo: detalle.match(/\bart[íi]?c?u?l?o?\.?\s*(\d+[\w.]*)/i)?.[1] ?? '',
        literal,
      })
    }
  }
  return cambios.sort((a, b) => a.pos - b.pos).map(({ pos: _pos, ...c }) => c)
}
