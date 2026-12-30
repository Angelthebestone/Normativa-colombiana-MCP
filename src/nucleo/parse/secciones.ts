export const abreBloqueCitado = (previo: string): boolean => {
  const t = previo.trimEnd()
  if (/quedar[áa]n? as[íi]\.$/.test(t) || /del siguiente tenor:?\.?$/i.test(t)) return true
  if (!t.endsWith(':')) return false
  const frase = t.slice(t.lastIndexOf('\n') + 1).replace(/^\s*ART[IÍ]CULO\s*\d[\d.]*[°º]?\.?/i, '')
  return /\b(?:art[íi]culos?|incisos?|par[áa]grafos?|numerales?|literal(?:es)?|qued|as[íi]\s*:|modific|adici|sustitu|subrog|reempl|t[ée]rminos)/i.test(frase)
}

// La letra va pegada («3A», «243-A»), en medio («2.2.1.3A.1.2», D. 1076) o suelta ante el punto o la nota («134 A.», «179 A Adicionado»); «297 - 2.»: medido el 2026-12-29.
export const NUM_ARTICULO = String.raw`[\d.]+(?:[A-Za-z]\.[\d.]+)*(?:-\d+|[ \t]+-[ \t]+\d+(?=[ \t]*\.)|(?<!\.)-[A-Z](?=[ \t]*(?:[.:–]|\n|$|Adicionad|Modificad)))?(?:[A-Za-z]|[ \t]+[A-Z](?=[ \t]*[.–-]|[ \t]+(?:Adicionad|Modificad)))?`
const RE_ANUNCIADOS = new RegExp(
  String.raw`\bart[íi]culos?\s+((?:${NUM_ARTICULO})(?:\s*(?:,|y|e)\s*${NUM_ARTICULO})*)`,
  'gi',
)
const RE_NUM_SUELTO = new RegExp(NUM_ARTICULO, 'g')

export function articulosAnunciados(intro: string): Set<string> {
  const nums = new Set<string>()
  for (const m of intro.matchAll(RE_ANUNCIADOS))
    for (const n of m[1]!.match(RE_NUM_SUELTO) ?? []) nums.add(n.replace(/\s+/g, '').replace(/\.$/, ''))
  return nums
}

// Los numerales se escriben «II.», «VIII-», «l-.», «1.» (SIC) o solos en el renglón anterior.
const NUMERAL = String.raw`(?:(?:[IVXl]+|\d+)[ \t]*[-–.]*[ \t]*\n?[ \t]*)?`
// Las sentencias antiguas espacian las letras del rótulo y a veces lo parten en dos renglones: «R E S\nU E L V E».
const espaciado = (palabra: string): string => [...palabra].join('[ \\t]*\\n?[ \\t]*')

export const SECCIONES = {
  antecedentes: new RegExp(String.raw`\n[ \t]*(?:${NUMERAL}ANTECEDENTES[^\n]{0,40}|[^\n]{0,60}\bAntecedentes(?: del [Tt]r[aá]mite[^\n]{0,30})?[ \t]*\.?)(?=\n)`),
  consideraciones: new RegExp(
    String.raw`\n[ \t]*(?:${NUMERAL}${espaciado('CONSIDERACIONES')}[^\n]{0,40}|(?:[IVX]+\.[ \t]*\n?[ \t]*)?Consideraciones (?:[Yy] [Ff]undamentos|de la (?:Corte|Sala))[ \t]*\.?|[IVX]+\.[ \t]*\n?[ \t]*Consideraciones[ \t]*\.?|${NUMERAL}SE CONSIDERA)(?=\n)`,
  ),
  // «SÍNTESIS DE LA / DECISIÓN», en dos renglones, no es el resuelve. RESOLUCION y DECIDE solo valen solos en el renglón.
  decision: new RegExp(String.raw`(?<!\bDE LA[ \t]*)\n[ \t]*${NUMERAL}(?:DECISI[ÓO]N|${espaciado('RESUELVE')}|${espaciado('FALLA')}|RESOLUCI[ÓO]N|DECIDE)[ \t]*[.:]?[ \t]*(?=\n)`),
  salvamentos: /\n[ \t]*SALVAMENTO[ \t]*\n?[ \t]*(?:PARCIAL[ \t]*\n?[ \t]*)?DE[ \t]*\n?[ \t]*VOTO\b/,
  aclaraciones: /\n[ \t]*ACLARACI[ÓO]N[ \t]*\n?[ \t]*(?:PARCIAL[ \t]*\n?[ \t]*)?DE[ \t]*\n?[ \t]*VOTO\b/,
} as const

/** Los rótulos que solo cuentan a falta del usual: «FUNDAMENTOS JURÍDICOS» como consideraciones y los votos en minúsculas tras el resuelve. */
const FUNDAMENTOS = new RegExp(String.raw`\n[ \t]*(?:[IVX]+[ \t]*[-–.]*[ \t]*\n?[ \t]*FUNDAMENTOS?(?:\s+JUR[IÍ]DICOS?)?|FUNDAMENTOS?\s+JUR[IÍ]DICOS?|FUNDAMENTOS)(?:\s+DE\s+LA\s+(?:DECISI[ÓO]N|SENTENCIA|PROVIDENCIA|CORTE|SALA))?[^\S\n]*[.:]?[^\S\n]*(?=\n)`, 'g')
// «2. Consideraciones», «V. Consideraciones del tribunal» y el «CONSIDERANDO» de un auto.
const CONSIDERACIONES_SUELTAS = /\n[ \t]*(?:(?:[IVX]+|\d{1,2})\.[ \t]*\n?[ \t]*Consideraciones(?: del [Tt]ribunal)?[ \t]*\.?|(?:(?:[IVX]+|\d{1,2})\.[ \t]*)?CONSIDERANDO[ \t]*:?)[ \t]*(?=\n)/g
// C-329/19 no escribe CONSIDERACIONES: el análisis de la Sala abre en el rótulo «Competencia», solo en su renglón.
const COMPETENCIA_SOLA = /\n[ \t]*Competencia[ \t]*\.?[ \t]*(?=\n)/g
const RESPALDOS_DE_CONSIDERACIONES = [FUNDAMENTOS, CONSIDERACIONES_SUELTAS, COMPETENCIA_SOLA] as const
const VOTOS_EN_MINUSCULA = [
  ['salvamentos', /\n[ \t]*Salvamento\s+(?:\p{L}+\s+)?de\s+voto\s+(?:y\s+[Aa]claraci[óo]n\s+de\s+voto\s+)?(?:\p{L}+\s+)?a\s+la\s+[Ss]entencia\b/gu],
  ['aclaraciones', /\n[ \t]*Aclaraci[óo]n\s+(?:\p{L}+\s+)?de\s+voto\s+a\s+la\s+[Ss]entencia\b/gu],
] as const

type NombreSeccion = keyof typeof SECCIONES

export const CLAVES_TRAMO = ['encabezado', 'antecedentes', 'consideraciones', 'decision', 'anexos', 'salvamentos', 'aclaraciones', 'notas'] as const

export type ClaveTramo = (typeof CLAVES_TRAMO)[number]

export const ROTULO_SECCION = {
  encabezado: 'encabezado de la relatoría (tema y síntesis)',
  antecedentes: 'antecedentes',
  consideraciones: 'consideraciones de la mayoría',
  decision: 'decisión',
  anexos: 'texto posterior a las firmas (anexos, votos u otros escritos)',
  salvamentos: 'salvamento de voto',
  aclaraciones: 'aclaración de voto',
  notas: 'notas al pie',
} as const satisfies Record<ClaveTramo, string> & Record<NombreSeccion, string>

/** La firma que cierra el resuelve en la Constitucional; a veces «Secretaria» y «General» van en dos renglones. */
export const FIRMA_CONSTITUCIONAL = /\n[ \t]*Secretari[oa]\s+General(?:[ \t]*\([^)\n]{0,5}\))?[ \t]*\.?(?=\n)/g

const MINIMO_TRAS_FIRMAS = 2_000
const ANTES_DE_LA_FIRMA = 1_500
// Dos rótulos de voto más juntos que esto son uno solo partido en renglones (C-233/21).
const ROTULO_DE_VOTO = 80

export const ENCABEZADO_PROVIDENCIA = 'encabezado de la providencia (corporación, partes y proceso)'

export type Tramo = { clave: ClaveTramo; etiqueta: string; desde: number; hasta: number }

const NOMBRE_FIRMANTE = /^[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ'’.\- ]*$/
const FIN_DEL_FIRMANTE = /\bA\s+LA\s+(?:SENTENCIA|PROVIDENCIA|ACLARACI|SALVAMENTO)|\bREFERENCIA\b|\bEXPEDIENTE\b|\bM\.?\s*P\.?\b/i

function firmanteDelVoto(texto: string, desde: number): string {
  const cola = texto.slice(desde, desde + 400)
  const m = cola.match(/\b(?:DE\s+LA[S]?\s+MAGISTRAD[AO][S]?|DE\s+LOS\s+MAGISTRADOS|DEL\s+MAGISTRAD[AO])\b/i)
  if (!m || m.index === undefined) return firmanteBajoElEncabezado(cola)
  let resto = cola.slice(m.index + m[0].length).replace(/^\s*PONENTE\b/i, '')
  const corte = resto.search(FIN_DEL_FIRMANTE)
  if (corte >= 0) resto = resto.slice(0, corte)
  const lineas: string[] = []
  for (const linea of resto.split('\n').map((x) => x.trim())) {
    if (!linea) {
      if (lineas.length && !/\s(?:Y|E)$/i.test(lineas.at(-1)!)) break
      continue
    }
    if (/[a-záéíóúñü]/.test(linea)) break
    lineas.push(linea)
  }
  const nombre = lineas.join(' ').replace(/\s+/g, ' ').replace(/[\s,]+$/, '').replace(/\s+(?:Y|E)$/i, '').trim()
  return nombre.length >= 6 && nombre.length <= 90 && NOMBRE_FIRMANTE.test(nombre) ? nombre : ''
}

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

type Marca = { readonly clave: ClaveTramo; readonly desde: number }

const esVoto = (clave: ClaveTramo): boolean => clave === 'salvamentos' || clave === 'aclaraciones'

/** Aparta lo que sigue a las firmas del resuelve, que la relatoría no rotula; los rótulos que haya dentro dejan de contar. O(n). */
function apartarTrasFirmas(texto: string, marcas: ReadonlyArray<Marca>, { firma, fin }: { readonly firma: RegExp; readonly fin: number }): ReadonlyArray<Marca> {
  const decision = marcas.find((m) => m.clave === 'decision')
  if (!decision) return marcas
  const cierre = [...texto.matchAll(firma)].find(
    (m) => m.index > decision.desde && /Magistrad[oa]/.test(texto.slice(m.index - ANTES_DE_LA_FIRMA, m.index)),
  )
  if (!cierre) return marcas
  const desde = cierre.index + cierre[0].length
  const hasta = marcas.find((m) => m.desde >= desde && esVoto(m.clave))?.desde ?? fin
  if (hasta - desde < MINIMO_TRAS_FIRMAS) return marcas
  const fuera = marcas.filter((m) => m.desde < desde || m.desde >= hasta)
  return [...fuera, { clave: 'anexos' as const, desde }].sort((a, b) => a.desde - b.desde)
}

function indicesDeVoto(texto: string): number[] {
  const marcas = [SECCIONES.salvamentos, SECCIONES.aclaraciones, ...VOTOS_EN_MINUSCULA.map(([, re]) => re)]
  return marcas.flatMap((re) => [...texto.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`))].flatMap((m) => (m.index === undefined ? [] : [m.index]))).sort((a, b) => a - b)
}

/** Serie [1], [2]… consecutiva hasta el final o hasta un voto. Un [1] suelto no basta. */
function serieDeNotas(texto: string, desde: number, hasta: number): boolean {
  const nums = [...texto.slice(desde, hasta).matchAll(/\n\[(\d{1,4})\]/g)].map((m) => Number(m[1]))
  return nums.length >= 2 && nums[0] === 1 && nums.every((n, i) => n === i + 1)
}

function notaSueltaTrasFirma(texto: string, firma: RegExp, votos: ReadonlyArray<number>): number | null {
  // C-221/92 cierra con «Sacretaria General» y una sola nota «1 Véase…».
  const cierres = [...texto.matchAll(firma), ...texto.matchAll(/\n[ \t]*Sacretaria\s+General[^\n]*(?=\n)/g)].flatMap((m) => (m.index === undefined ? [] : [m]))
  const cierre = cierres.sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).at(-1)
  if (cierre?.index === undefined) return null
  const desde = cierre.index + cierre[0].length
  const m = /\n1[ \t]+[A-Za-záéíóúñüÁÉÍÓÚÑÜ]/.exec(texto.slice(desde))
  if (m?.index === undefined) return null
  const p = desde + m.index
  // Una lista de anexos sigue con «2 …»; la nota única de C-221/92 no.
  if (votos.some((v) => v > p) || /\n2[ \t.]/.test(texto.slice(p + 1))) return null
  return p
}

function notasTrasFirma(texto: string, firma: RegExp, votos: ReadonlyArray<number>): number | null {
  const cierre = [...texto.matchAll(firma)].at(-1)
  if (cierre?.index === undefined) return null
  const m = /\n\[1\]/.exec(texto.slice(cierre.index + cierre[0].length))
  if (m?.index === undefined) return null
  const p = cierre.index + cierre[0].length + m.index
  return votos.some((v) => v > p) ? null : p
}

function inicioDeNotas(texto: string, firma?: RegExp): number | null {
  const votos = indicesDeVoto(texto)
  // Una lista «[1]… [2]…» de la motivación no son notas: la decisión viene después.
  const primeraDecision = texto.search(SECCIONES.decision)
  for (const m of [...texto.matchAll(/\n\[1\]/g)].reverse()) {
    if (m.index === undefined || m.index < primeraDecision) continue
    const hasta = votos.find((v) => v > m.index) ?? texto.length
    if (serieDeNotas(texto, m.index, hasta)) return m.index
  }
  if (!firma) return null
  return notasTrasFirma(texto, firma, votos) ?? notaSueltaTrasFirma(texto, firma, votos)
}

function marcasDeRespaldo(texto: string, marcas: ReadonlyArray<Marca>): ReadonlyArray<Marca> {
  const decisiones = marcas.filter((m) => m.clave === 'decision').map((m) => m.desde)
  const resuelve = decisiones.length ? Math.min(...decisiones) : texto.length
  const votos = VOTOS_EN_MINUSCULA.flatMap(([clave, re]) => [...texto.matchAll(re)].filter((m) => m.index > resuelve).map((m) => ({ clave, desde: m.index })))
  // Un «CONSIDERACIONES» dentro de un salvamento no impide tomar «FUNDAMENTOS JURÍDICOS» de la mayoría (SU-047/99, 2026-12-29).
  if (marcas.some((m) => m.clave === 'consideraciones' && m.desde < resuelve)) return votos
  const sueltas = RESPALDOS_DE_CONSIDERACIONES.flatMap((re) => [...texto.matchAll(re)])
  return [...votos, ...sueltas.filter((m) => m.index < resuelve).map((m) => ({ clave: 'consideraciones' as const, desde: m.index }))]
}

/** Una «DECISION» anterior a las consideraciones es un descriptor o una cita si más adelante hay otra (C-577/11). O(n). */
function sinDecisionPrematura(texto: string, marcas: ReadonlyArray<Marca>): Marca[] {
  const primerVoto = Math.min(texto.length, ...marcas.filter((m) => esVoto(m.clave)).map((m) => m.desde))
  const fundamentos = [
    ...marcas.filter((m) => m.clave === 'consideraciones').map((m) => m.desde),
    ...RESPALDOS_DE_CONSIDERACIONES.flatMap((re) => [...texto.matchAll(re)].map((m) => m.index)),
  ]
  const primero = Math.min(...fundamentos.filter((i) => i < primerVoto))
  const hayPosterior = marcas.some((m) => m.clave === 'decision' && m.desde > primero)
  return marcas.filter((m) => !(hayPosterior && m.clave === 'decision' && m.desde < primero))
}

/** Cierre de casación: «En mérito… NO CASA», no «Sala de Casación» ni el recurso en la motivación. */
const CIERRE_CASACION = /\n[ \t]*En (?:m[eé]rito de|armon[ií]a con) (?:lo expuesto|las? [^,.]{0,60}consideraciones)[\s\S]{0,500}?\b(?:NO\s+)?CASA\b/i
// Una orden abre en infinitivo («1°. Declarar fundado…»); una lista de la motivación, no.
const ORDEN_UNO = /\n[ \t]*1[°º.]+[ \t]+[a-záéíóúñ]+(?:ar|er|ir)(?:se)?\b/gi
const ORDEN_DOS = /\n[ \t]*2[°º.]+[ \t]+[a-záéíóúñ]+(?:ar|er|ir)(?:se)?\b/i
const FIRMA_CIERRE = /\n[ \t]*(?:Notif[ií]quese|C[oó]piese|Firmad[oa] electr[oó]nicamente|Consejero(?:s)? de Estado)/i

/** Sin RESUELVE, las órdenes 1°. 2°. … solo abren decisión si cierran el texto, antes de la firma. */
function decisionPorOrdenes(texto: string): number | null {
  const hallados = [...texto.matchAll(ORDEN_UNO)].flatMap((m) => (m.index === undefined ? [] : [m.index]))
  const desde = hallados.at(-1)
  if (desde === undefined || desde < texto.length * 0.55) return null
  const cola = texto.slice(desde)
  if (!ORDEN_DOS.test(cola) || !FIRMA_CIERRE.test(cola)) return null
  return desde
}

export type OpcionesDeMapa = { readonly encabezado?: string; readonly firma?: RegExp; readonly cierreCasacion?: true }

export function mapaDeSecciones(texto: string, { encabezado = ROTULO_SECCION.encabezado, firma, cierreCasacion }: OpcionesDeMapa = {}): Tramo[] {
  let marcas: Marca[] = []
  for (const clave of Object.keys(SECCIONES) as NombreSeccion[]) {
    const re = new RegExp(SECCIONES[clave].source, 'g')
    for (const m of texto.matchAll(re)) if (m.index !== undefined) marcas.push({ clave, desde: m.index })
  }
  if (cierreCasacion && !marcas.some((m) => m.clave === 'decision')) {
    const cierre = CIERRE_CASACION.exec(texto)
    if (cierre?.index !== undefined) marcas.push({ clave: 'decision', desde: cierre.index })
  }
  if (!marcas.some((m) => m.clave === 'decision')) {
    const ordenes = decisionPorOrdenes(texto)
    if (ordenes !== null) marcas.push({ clave: 'decision', desde: ordenes })
  }
  marcas = sinDecisionPrematura(texto, marcas)
  const notas = inicioDeNotas(texto, firma)
  marcas.push(...marcasDeRespaldo(texto, marcas))
  marcas.sort((a, b) => a.desde - b.desde)

  const tramos: Tramo[] = []
  for (const marca of firma ? apartarTrasFirmas(texto, marcas, { firma, fin: notas ?? texto.length }) : marcas) {
    const ultimo = tramos.at(-1)
    const repetible = esVoto(marca.clave)
    if (ultimo && ultimo.clave === marca.clave && !repetible) continue
    if (repetible && ultimo && esVoto(ultimo.clave) && marca.desde - ultimo.desde < ROTULO_DE_VOTO) continue
    // Dentro de un voto, un «CONSIDERACIONES DE LA CORTE» es una cita: nunca la mayoría.
    if (!repetible && tramos.some((t) => t.clave === 'decision') && tramos.some((t) => esVoto(t.clave))) continue
    if (marca.clave === 'antecedentes' && tramos.some((t) => t.clave !== 'antecedentes')) continue
    const quien = repetible ? firmanteDelVoto(texto, marca.desde) : ''
    tramos.push({
      clave: marca.clave,
      etiqueta: quien ? `${ROTULO_SECCION[marca.clave]} — ${quien}` : ROTULO_SECCION[marca.clave],
      desde: marca.desde,
      hasta: texto.length,
    })
  }

  if (!tramos.length) {
    return [{ clave: 'encabezado', etiqueta: encabezado, desde: 0, hasta: texto.length }]
  }
  if (tramos[0]!.desde > 0) {
    tramos.unshift({ clave: 'encabezado', etiqueta: encabezado, desde: 0, hasta: tramos[0]!.desde })
  }

  if (notas !== null) {
    const voto = tramos.find((t) => esVoto(t.clave) && t.desde > notas)
    const fin = voto?.desde ?? texto.length
    while (tramos.length > 1 && tramos.at(-1)!.desde >= notas && tramos.at(-1)!.desde < fin) tramos.pop()
    const tramo = { clave: 'notas' as const, etiqueta: ROTULO_SECCION.notas, desde: notas, hasta: fin }
    if (voto) tramos.splice(tramos.findIndex((t) => t.desde === voto.desde), 0, tramo)
    else if (notas > tramos.at(-1)!.desde) tramos.push(tramo)
  }

  for (let i = 0; i < tramos.length - 1; i++) tramos[i]!.hasta = tramos[i + 1]!.desde
  return tramos
}
