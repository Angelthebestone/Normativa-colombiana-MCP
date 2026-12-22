const DOCUMENTO_EXTERNO = /\b(?:Manual|Protocolo|Gu[íi]a|Cartilla|Instructivo|Anexo)\b[^.;\n]{0,110}/g

function documentosRemitidos(texto: string): string[] {
  const plano = texto.replace(/\s+/g, ' ')
  const vistos = new Set<string>()
  for (const m of plano.matchAll(DOCUMENTO_EXTERNO)) {
    const doc = m[0].replace(/\s+/g, ' ').replace(/[,;:]$/, '').trim()
    if (/\b(?:Ley|Decreto|Resoluci[óo]n|Acuerdo|Circular)\s*\d/i.test(doc)) continue
    if (doc.length < 12) continue
    vistos.add(doc.length > 120 ? `${doc.slice(0, 119)}…` : doc)
  }
  return [...vistos]
}

const ERRATAS_VERIFICADAS = ['validas', 'intensión']

export function advertenciasVigencia(texto: string): string[] {
  const avisos: string[] = []
  const derogado = (texto.match(/\bDerogad[oa]\b/gi) ?? []).length
  const modificado = (texto.match(/\bModificad[oa] por\b/gi) ?? []).length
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
