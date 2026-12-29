export const abreBloqueCitado = (previo: string): boolean => {
  const t = previo.trimEnd()
  if (/quedar[áa]n? as[íi]\.$/.test(t)) return true
  if (!t.endsWith(':')) return false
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

// Los numerales se escriben «II.», «VIII-», «l-.» o solos en el renglón anterior.
const NUMERAL = String.raw`(?:[IVXl]+[ \t]*[-–.]*[ \t]*\n?[ \t]*)?`
// Las sentencias antiguas espacian las letras del rótulo y a veces lo parten en dos renglones: «R E S\nU E L V E».
const espaciado = (palabra: string): string => [...palabra].join('[ \\t]*\\n?[ \\t]*')

export const SECCIONES = {
  antecedentes: new RegExp(String.raw`\n[ \t]*(?:${NUMERAL}ANTECEDENTES[^\n]{0,40}|[^\n]{0,60}\bAntecedentes[ \t]*\.?)(?=\n)`),
  consideraciones: new RegExp(
    String.raw`\n[ \t]*(?:${NUMERAL}CONSIDERACIONES[^\n]{0,40}|(?:[IVX]+\.[ \t]*\n?[ \t]*)?Consideraciones (?:[Yy] [Ff]undamentos|de la (?:Corte|Sala))[ \t]*\.?|[IVX]+\.[ \t]*\n?[ \t]*Consideraciones[ \t]*\.?)(?=\n)`,
  ),
  // «SÍNTESIS DE LA / DECISIÓN», en dos renglones, no es el resuelve.
  decision: new RegExp(String.raw`(?<!\bDE LA[ \t]*)\n[ \t]*${NUMERAL}(?:DECISI[ÓO]N|${espaciado('RESUELVE')}|${espaciado('FALLA')})[ \t]*[.:]?[ \t]*(?=\n)`),
  salvamentos: /\n[ \t]*SALVAMENTO[ \t]*\n?[ \t]*(?:PARCIAL[ \t]*\n?[ \t]*)?DE[ \t]*\n?[ \t]*VOTO\b/,
  aclaraciones: /\n[ \t]*ACLARACI[ÓO]N[ \t]*\n?[ \t]*(?:PARCIAL[ \t]*\n?[ \t]*)?DE[ \t]*\n?[ \t]*VOTO\b/,
} as const

/** Los rótulos que solo cuentan a falta del usual: «FUNDAMENTOS JURÍDICOS» como consideraciones y los votos en minúsculas tras el resuelve. */
const FUNDAMENTOS = new RegExp(String.raw`\n[ \t]*(?:[IVX]+[ \t]*[-–.]*[ \t]*\n?[ \t]*FUNDAMENTOS?(?:\s+JUR[IÍ]DICOS?)?|FUNDAMENTOS?\s+JUR[IÍ]DICOS?)[ \t]*[.:]?[ \t]*(?=\n)`, 'g')
const VOTOS_EN_MINUSCULA = [
  ['salvamentos', /\n[ \t]*Salvamento\s+(?:\p{L}+\s+)?de\s+voto\s+(?:\p{L}+\s+)?a\s+la\s+[Ss]entencia\b/gu],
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

function inicioDeNotas(texto: string): number | null {
  const marcas = [...texto.matchAll(/\n\[1\][ \n]/g)].map((m) => m.index).filter((i) => i > texto.length * 0.6)
  if (!marcas.length) return null
  const p = marcas.at(-1)!
  const siguientes = (texto.slice(p).match(/\n\[\d{1,4}\][ \n]/g) ?? []).length
  return siguientes >= 5 ? p : null
}

function marcasDeRespaldo(texto: string, marcas: ReadonlyArray<Marca>): ReadonlyArray<Marca> {
  const resuelve = Math.min(...marcas.filter((m) => m.clave === 'decision').map((m) => m.desde))
  const votos = VOTOS_EN_MINUSCULA.flatMap(([clave, re]) => [...texto.matchAll(re)].filter((m) => m.index > resuelve).map((m) => ({ clave, desde: m.index })))
  if (marcas.some((m) => m.clave === 'consideraciones')) return votos
  return [...votos, ...[...texto.matchAll(FUNDAMENTOS)].map((m) => ({ clave: 'consideraciones' as const, desde: m.index }))]
}

export type OpcionesDeMapa = { readonly encabezado?: string; readonly firma?: RegExp }

export function mapaDeSecciones(texto: string, { encabezado = ROTULO_SECCION.encabezado, firma }: OpcionesDeMapa = {}): Tramo[] {
  const marcas: Marca[] = []
  for (const clave of Object.keys(SECCIONES) as NombreSeccion[]) {
    const re = new RegExp(SECCIONES[clave].source, 'g')
    for (const m of texto.matchAll(re)) if (m.index !== undefined) marcas.push({ clave, desde: m.index })
  }
  const notas = inicioDeNotas(texto)
  marcas.push(...marcasDeRespaldo(texto, marcas))
  marcas.sort((a, b) => a.desde - b.desde)

  const tramos: Tramo[] = []
  for (const marca of firma ? apartarTrasFirmas(texto, marcas, { firma, fin: notas ?? texto.length }) : marcas) {
    const ultimo = tramos.at(-1)
    const repetible = esVoto(marca.clave)
    if (ultimo && ultimo.clave === marca.clave && !repetible) continue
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
    while (tramos.length > 1 && tramos.at(-1)!.desde >= notas) tramos.pop()
    if (notas > tramos.at(-1)!.desde) {
      tramos.push({ clave: 'notas', etiqueta: ROTULO_SECCION.notas, desde: notas, hasta: texto.length })
    }
  }

  for (let i = 0; i < tramos.length - 1; i++) tramos[i]!.hasta = tramos[i + 1]!.desde
  return tramos
}
