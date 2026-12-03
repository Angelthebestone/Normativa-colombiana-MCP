export type Cambio = {
  accion: string
  norma: string
  anio: string
  articulo: string
  /** La nota completa, palabra por palabra: es lo que hay que poder citar. */
  literal: string
}

// «Decreto Nacional» es corriente en las notas: sin admitirla, 41 de las 14 normas
// medidas el 2026-09-28 quedaban sin año teniéndolo escrito.
const NORMA_CITADA =
  /\b(Ley|Decreto(?:\s+(?:Ley|Nacional))?|Resoluci[óo]n|Acuerdo|Circular|Acto\s+Legislativo)\s+(\d[\d.]*)\s+de\s+(\d{4})/i
const SENTENCIA_CITADA = /\b((?:C|T|SU|A)-\s?\d{1,4})\b/i

// El portal escribe las notas de tres maneras (pasiva, activa entre paréntesis y
// control constitucional): el art. 6 de la Ley 1221 de 2008 lleva las tres. Las dos
// últimas exigen que la nota identifique la norma o la sentencia; sin eso entra la
// prosa del articulado, que apunta al revés.
const FORMAS = [
  {
    // Aunque no diga qué norma cambió, sigue siendo un cambio anotado.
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

// Reconstruye qué le pasó a un artículo desde las notas del portal (el Decreto
// 1083 trae 324). La nota literal va siempre junto a los campos sueltos: completar
// lo que no dice convierte una laguna en una afirmación falsa. No se ordena ni se
// decide qué cambio gana; el orden es el del documento.
export function historial(texto: string): Cambio[] {
  // Se recoge la posición porque las tres formas se buscan en pasadas distintas.
  const cambios: (Cambio & { pos: number })[] = []
  const vistos = new Set<string>()

  for (const { re, exigeReferencia } of FORMAS) {
    for (const m of texto.matchAll(re)) {
      const detalle = m[2] ?? ''
      const norma = detalle.match(NORMA_CITADA)
      const sentencia = detalle.match(SENTENCIA_CITADA)
      if (exigeReferencia && !norma && !sentencia) continue
      // La prosa de una ley que transcribe un artículo ya modificado («modificado
      // por la Ley 2101 de 2021, el cual quedará así:») describe a OTRA norma.
      if (!exigeReferencia && /\bqued(?:ar[áa]|a)\s+as[ií]/i.test(m[0])) continue

      // La nota se lee hasta 160 caracteres: truncada en silencio se leería completa.
      const literal =
        m[0].replace(/\s+/g, ' ').trim().replace(/[,.;]$/, '') + (detalle.length >= 160 ? '…' : '')
      if (vistos.has(literal)) continue // el portal repite la misma nota en varios apartes
      vistos.add(literal)

      const verbo = (m[1] ?? '').toLowerCase()
      cambios.push({
        pos: m.index,
        accion: PARTICIPIO[verbo] ?? verbo.replace(/a$/, 'o'),
        norma: norma ? `${norma[1]} ${norma[2]}` : sentencia ? `Sentencia ${sentencia[1]}` : '',
        // Sin norma citada, el año es el último de la nota: "C-337 de fecha mayo 11
        // de 2011".
        anio: norma?.[3] ?? (sentencia ? (detalle.match(/\b((?:19|20)\d{2})\b(?![\s\S]*\b(?:19|20)\d{2}\b)/)?.[1] ?? '') : ''),
        articulo: detalle.match(/\bart[íi]?c?u?l?o?\.?\s*(\d+[\w.]*)/i)?.[1] ?? '',
        literal,
      })
    }
  }
  return cambios.sort((a, b) => a.pos - b.pos).map(({ pos: _pos, ...c }) => c)
}
