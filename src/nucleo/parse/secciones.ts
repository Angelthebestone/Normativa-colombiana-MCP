/**
 * Un encabezado ocupa su propio renglón y va en mayúsculas: sin eso, prosa como «Decisión frente a la cual
 * presentó recurso…» pasaba por encabezado de la decisión. La Suprema escribe además «RESUELVE:» y «ANTECEDENTES
 * RELEVANTES» (medido el 2026-09-24 sobre doce providencias), y los encabezados de voto se parten por renglones.
 */
export const SECCIONES = {
  antecedentes: /\n[ \t]*(?:[IVX]+\.?[ \t]*)?ANTECEDENTES[^\n]{0,40}(?=\n)/,
  consideraciones: /\n[ \t]*(?:[IVX]+\.?[ \t]*)?CONSIDERACIONES[^\n]{0,40}(?=\n)/,
  decision: /\n[ \t]*(?:[IVX]+\.?[ \t]*)?(?:DECISI[ÓO]N|RESUELVE|FALLA)[ \t]*[.:]?[ \t]*(?=\n)/,
  salvamentos: /\n[ \t]*SALVAMENTO[ \t]*\n?[ \t]*(?:PARCIAL[ \t]*\n?[ \t]*)?DE[ \t]*\n?[ \t]*VOTO\b/,
  aclaraciones: /\n[ \t]*ACLARACI[ÓO]N[ \t]*\n?[ \t]*(?:PARCIAL[ \t]*\n?[ \t]*)?DE[ \t]*\n?[ \t]*VOTO\b/,
} as const

export type NombreSeccion = keyof typeof SECCIONES

/** Publica el enum de `leer_providencia`: una sola lista, no dos copias. */
export const CLAVES_TRAMO = ['encabezado', 'antecedentes', 'consideraciones', 'decision', 'salvamentos', 'aclaraciones', 'notas'] as const

export type ClaveTramo = (typeof CLAVES_TRAMO)[number]

/** Rótulo visible: "de la mayoría" y no a secas, para que se note de quién es lo que se lee. */
// Los dos `satisfies` exigen rótulo por clave y que toda sección con encabezado esté arriba.
export const ROTULO_SECCION = {
  encabezado: 'encabezado de la relatoría (tema y síntesis)',
  antecedentes: 'antecedentes',
  consideraciones: 'consideraciones de la mayoría',
  decision: 'decisión',
  salvamentos: 'salvamento de voto',
  aclaraciones: 'aclaración de voto',
  notas: 'notas al pie',
} as const satisfies Record<ClaveTramo, string> & Record<NombreSeccion, string>

/** Precede al primer encabezado; en la Suprema y el Consejo no hay relatoría, solo partes y proceso. */
export const ENCABEZADO_PROVIDENCIA = 'encabezado de la providencia (corporación, partes y proceso)'

export type Tramo = { clave: ClaveTramo; etiqueta: string; quien: string; desde: number; hasta: number }

const NOMBRE_FIRMANTE = /^[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ'’.\- ]*(?:\s+(?:Y|E)\s+[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ'’.\- ]*)*$/
const FIN_DEL_FIRMANTE = /\bA\s+LA\s+(?:SENTENCIA|PROVIDENCIA|ACLARACI|SALVAMENTO)|\bREFERENCIA\b|\bEXPEDIENTE\b|\bM\.?\s*P\.?\b/i

/** Degrada a cadena vacía a propósito: el nombre es precisión añadida, no el requisito. */
function firmanteDelVoto(texto: string, desde: number): string {
  const cola = texto.slice(desde, desde + 400)
  const m = cola.match(/\b(?:DE\s+LA[S]?\s+MAGISTRAD[AO][S]?|DE\s+LOS\s+MAGISTRADOS|DEL\s+MAGISTRAD[AO])\b/i)
  if (!m || m.index === undefined) return firmanteBajoElEncabezado(cola)
  let resto = cola.slice(m.index + m[0].length).replace(/^\s*PONENTE\b/i, '')
  const corte = resto.search(FIN_DEL_FIRMANTE)
  if (corte >= 0) resto = resto.slice(0, corte)
  const lineas: string[] = []
  for (const linea of resto.split('\n').map((x) => x.trim())) {
    // Un voto conjunto separa los nombres con "Y" y un renglón en blanco (SU-020/22).
    if (!linea) {
      if (lineas.length && !/\s(?:Y|E)$/i.test(lineas.at(-1)!)) break
      continue
    }
    // El primer renglón con minúscula ya es otra cosa (tema de la relatoría o prosa).
    if (/[a-záéíóúñü]/.test(linea)) break
    lineas.push(linea)
  }
  const nombre = lineas.join(' ').replace(/\s+/g, ' ').replace(/[\s,]+$/, '').replace(/\s+(?:Y|E)$/i, '').trim()
  return nombre.length >= 6 && nombre.length <= 90 && NOMBRE_FIRMANTE.test(nombre) ? nombre : ''
}

/** Forma de la Suprema: versal y "Magistrado" debajo; sin este último, el versal puede ser una parte. */
function firmanteBajoElEncabezado(cola: string): string {
  const renglones = cola
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
  const [primero, segundo] = [renglones[1] ?? '', renglones[2] ?? '']
  return /^Magistrad[oa]\b/i.test(segundo) && primero.length >= 6 && primero.length <= 90 && NOMBRE_FIRMANTE.test(primero)
    ? primero
    : ''
}

/** Último "[1]" a renglón propio del 40 % final y solo con cinco llamadas detrás: sin ambas, se lleva media providencia. */
function inicioDeNotas(texto: string): number | null {
  const marcas = [...texto.matchAll(/\n\[1\][ \n]/g)].map((m) => m.index).filter((i) => i > texto.length * 0.6)
  if (!marcas.length) return null
  const p = marcas.at(-1)!
  const siguientes = (texto.slice(p).match(/\n\[\d{1,4}\][ \n]/g) ?? []).length
  return siguientes >= 5 ? p : null
}

/** Tramos en orden y sin huecos: cada carácter del documento cae en exactamente uno. */
export function mapaDeSecciones(texto: string, encabezado: string = ROTULO_SECCION.encabezado): Tramo[] {
  const marcas: { clave: NombreSeccion; desde: number }[] = []
  for (const clave of Object.keys(SECCIONES) as NombreSeccion[]) {
    const re = new RegExp(SECCIONES[clave].source, 'g')
    for (const m of texto.matchAll(re)) if (m.index !== undefined) marcas.push({ clave, desde: m.index })
  }
  marcas.sort((a, b) => a.desde - b.desde)

  const tramos: Tramo[] = []
  for (const marca of marcas) {
    const ultimo = tramos.at(-1)
    // Tras "III. DECISIÓN" viene "RESUELVE", que la continúa y no es otra sección; los votos sí se repiten.
    const repetible = marca.clave === 'salvamentos' || marca.clave === 'aclaraciones'
    if (ultimo && ultimo.clave === marca.clave && !repetible) continue
    const quien = repetible ? firmanteDelVoto(texto, marca.desde) : ''
    tramos.push({
      clave: marca.clave,
      quien,
      etiqueta: quien ? `${ROTULO_SECCION[marca.clave]} — ${quien}` : ROTULO_SECCION[marca.clave],
      desde: marca.desde,
      hasta: texto.length,
    })
  }

  if (!tramos.length) {
    return [{ clave: 'encabezado', etiqueta: encabezado, quien: '', desde: 0, hasta: texto.length }]
  }
  if (tramos[0]!.desde > 0) {
    tramos.unshift({ clave: 'encabezado', etiqueta: encabezado, quien: '', desde: 0, hasta: tramos[0]!.desde })
  }

  const notas = inicioDeNotas(texto)
  if (notas !== null) {
    while (tramos.length > 1 && tramos.at(-1)!.desde >= notas) tramos.pop()
    if (notas > tramos.at(-1)!.desde) {
      tramos.push({ clave: 'notas', etiqueta: ROTULO_SECCION.notas, quien: '', desde: notas, hasta: texto.length })
    }
  }

  for (let i = 0; i < tramos.length - 1; i++) tramos[i]!.hasta = tramos[i + 1]!.desde
  return tramos
}

export function etiquetaEn(mapa: Tramo[], pos: number): string {
  return (mapa.find((t) => pos >= t.desde && pos < t.hasta) ?? mapa.at(-1)!).etiqueta
}

/** "Dame las aclaraciones" quiere decir todas: cada voto se concatena bajo su rótulo. */
export function seccion(texto: string, cual: ClaveTramo, encabezado?: string): string | null {
  const partes = mapaDeSecciones(texto, encabezado).filter((t) => t.clave === cual)
  if (!partes.length) return null
  return partes.map((t) => `--- ${t.etiqueta} ---\n${texto.slice(t.desde, t.hasta).trim()}`).join('\n\n').trim()
}

export const seccionesPresentes = (texto: string): ClaveTramo[] => [
  ...new Set(mapaDeSecciones(texto).map((t) => t.clave)),
]
