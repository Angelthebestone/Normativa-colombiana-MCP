// El tope corta en frontera de palabra, nunca a mitad.
const DOCUMENTO_EXTERNO = /\b(?:Manual|Protocolo|Gu[íi]a|Cartilla|Instructivo|Anexo)\b[^.;\n]{0,110}(?![A-Za-zÁÉÍÓÚÜÑáéíóúüñ\d])/g

const NOMBRE_MINIMO = 12

/** El nombre acaba en la comilla que lo cerraba: abierta antes de él, quedaba suelta y repetía el aviso. */
function hastaLaComilla(doc: string): string {
  const curvas = doc.replace(/^([^“«]*?)[”»].*$/, '$1')
  if (curvas.split('"').length % 2) return curvas
  const antes = curvas.slice(0, curvas.indexOf('"'))
  // La comilla abre el nombre («Manual "de Buenas Prácticas…»): se quita ella, no el nombre.
  return antes.length < NOMBRE_MINIMO ? curvas.replace('"', '') : antes
}

// «El presente Protocolo…» habla del documento que se lee: de esa clase solo es ajeno el que se nombra «de …».
const EL_PROPIO = /\b(?:presente|este|esta)\s+(Manual|Protocolo|Gu[íi]a|Cartilla|Instructivo|Anexo)\b/gi
const NOMBRADO_DE_OTRO = /^\S+\s+(?:de|del)\s+[A-ZÁÉÍÓÚÑ]/

function documentosRemitidos(texto: string): string[] {
  const plano = texto.replace(/\s+/g, ' ')
  const vistos = new Set<string>()
  const propios = new Set([...plano.matchAll(EL_PROPIO)].map((m) => String(m[1]).toLowerCase()))
  for (const m of plano.matchAll(DOCUMENTO_EXTERNO)) {
    const doc = hastaLaComilla(m[0]).replace(/[\s,;:(]+$/, '').trim()
    if (propios.has(String(doc.split(/[\s,;:]/)[0]).toLowerCase()) && !NOMBRADO_DE_OTRO.test(doc)) continue
    if (/\b(?:Ley|Decreto|Resoluci[óo]n|Acuerdo|Circular)\s*\d/i.test(doc)) continue
    if (doc.length < NOMBRE_MINIMO) continue
    vistos.add(doc)
  }
  return [...vistos]
}

const ERRATAS_VERIFICADAS = ['validas', 'intensión']

// «el artículo 5, modificado por la Ley 9,» en mitad de una frase habla de otra norma; entre signos es una nota (DIAN oficio 70413 de 2005, medido el 2026-12-29).
// «ARTÍCULO 3o, modificado por…», al comienzo del renglón, sí es la nota del artículo.
const esInciso = (texto: string, desde: number): boolean => {
  const renglon = texto.slice(Math.max(0, desde - 300), desde).split('\n').at(-1)!
  return texto[desde] === 'm' && /,\s*$/.test(renglon) && !/[(<[][^)>\]]*$/.test(renglon) && !/^\s*(?:art[ií]culo|inciso|par[aá]grafo|numeral|literal)\b[^.;,]{0,30},\s*$/i.test(renglon)
}

export function advertenciasVigencia(texto: string): string[] {
  const avisos: string[] = []
  const derogado = (texto.match(/\bDerogad[oa]\b/gi) ?? []).length
  const modificado = [...texto.matchAll(/\bModificad[oa] por\b/gi)].filter((m) => !esInciso(texto, m.index)).length
  const reformado = (texto.match(/\(\s*(?:Adiciona|Modifica|Deroga|Sustituye|Subroga|Corrige)\b[^)\n]{0,160}\)/gi) ?? []).length
  const notas = texto.match(/\bDeclarad[oa]s?\b(?=[^\n]{0,160}\b(?:C|T|SU)-\s?\d)[^\n]{0,300}/gi) ?? []
  const exequibles = notas.filter((n) => /\bexequible/i.test(n) && !/inexequib|condicionad|entendid|entiend|t[eé]rminos|siempre que|salvo|inhib/i.test(n)).length
  const constitucional = notas.length - exequibles
  if (derogado) avisos.push(`El texto mostrado contiene ${derogado} marca(s) de derogatoria. Verifica si el aparte que te interesa sigue vigente.`)
  if (modificado) avisos.push(`Contiene ${modificado} nota(s) de "Modificado por". El texto original pudo haber cambiado.`)
  if (reformado) avisos.push(`Contiene ${reformado} nota(s) del portal en activa ("Adiciona…", "Deroga…"). Las notas salen con norma y seccion="historial".`)
  if (constitucional) {
    avisos.push(
      `Contiene ${constitucional} nota(s) de control constitucional (exequibilidad condicionada, inexequibilidad o inhibición). El aparte afectado puede no regir tal como está escrito: lee la sentencia citada.`,
    )
  }
  if (exequibles) avisos.push(`Contiene ${exequibles} nota(s) que declaran exequible el texto o un aparte: el alcance de esa decisión está en la sentencia citada.`)
  for (const doc of documentosRemitidos(texto)) {
    avisos.push(
      `Este artículo remite a un documento externo: «${doc}». Esta herramienta NO lo consulta —no está en ninguna de sus fuentes—, así que la regla que ese documento fija no puede leerse aquí. Búscalo aparte antes de concluir que el artículo no dice nada sobre el punto.`,
    )
  }
  const erratas = ERRATAS_VERIFICADAS.filter((e) => texto.includes(e))
  if (erratas.length) {
    avisos.push(
      `El texto se transcribe literalmente, tal como lo publica la fuente, sin corregir sus erratas (aparece ${erratas.map((e) => `«${e}»`).join(', ')}): si lo citas, cítalo así o advierte la errata.`,
    )
  }
  return avisos
}

export type Cambio = {
  accion: string
  norma: string
  anio: string
  articulo: string
  literal: string
}

const NORMA_CITADA =
  /\b(Ley|Decreto(?:\s+(?:Ley|Nacional))?|Resoluci[óo]n|Acuerdo|Circular|Acto\s+Legislativo)\s+(\d[\d.]*)\s+de\s+(\d{4})/i
const SENTENCIA_CITADA = /\b((?:C|T|SU|A)-\s?\d{1,4})\b/i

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
      if (!exigeReferencia && /\bqued(?:ar[áa]|a)\s+as[ií]/i.test(m[0])) continue

      const literal =
        m[0].replace(/\s+/g, ' ').trim().replace(/[,.;]$/, '') + (detalle.length >= 160 ? '…' : '')
      if (vistos.has(literal)) continue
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
