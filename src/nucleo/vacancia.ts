/**
 * ¿La norma ya empezó a regir? Solo la entrada en vigor diferida, que es la que
 * se cobra caro si se ignora: «regirá seis (6) meses después de su promulgación»
 * (Ley 1801 de 2016), «entrará en vigor el 01 de julio de 2025» (Ley 2381).
 *
 * NADA AFIRMA VIGENCIA. Se calcula la fecha que fija la propia cláusula y, si aún
 * no llegó, se cita la cláusula literal; si el texto no permite calcularla
 * (condicionada, plazo sin fecha de publicación) se declara `no_consta` y no se
 * avisa. `rige` significa «su cláusula ya se cumplió», no «está vigente»: eso
 * otro lo deciden la ficha, la derogatoria y el control constitucional.
 *
 * Medido el 2026-09-28 sobre 15 normas del Gestor y el CGP: la cláusula no es el
 * último artículo por regla (en la Ley 2381 el 95 es «Derogatorias»), una norma
 * puede entrar por tramos, y se reconoce por su título («Vigencia», «Vigencias y
 * derogatorias»…) o por una fórmula que toma la propia norma como sujeto: «el
 * presente artículo entrará en vigencia…» no es la cláusula de la ley, y «perderá
 * vigencia el …» fija un vencimiento, no una entrada en vigor.
 */
import { segmentar } from './documento.ts'
import { fechaBogota } from './fecha.ts'
import { colapsarEspacios, sinTildes } from './parse/texto.ts'

export type Vacancia =
  | { readonly tipo: 'rige' }
  | { readonly tipo: 'aun_no_rige'; readonly desde: string; readonly clausula: string }
  | { readonly tipo: 'aun_no_rige_en_parte'; readonly desde: string; readonly clausula: string }
  | { readonly tipo: 'no_consta' }

export type Opciones = { readonly publicacion?: string; readonly expedicion?: string; readonly hoy?: Date }

const MESES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9,
  octubre: 10, noviembre: 11, diciembre: 12,
}
/** Los números en letras que aparecen en las fechas y plazos medidos. */
const NUMEROS: Record<string, number> = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26,
  veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70,
  ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500,
  seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900,
}

/** «seis», «veinticuatro», «dos mil doce», «mil novecientos noventa y tres». */
function numeroEnLetras(frase: string): number | null {
  const palabras = sinTildes(frase).toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((p) => p && p !== 'y')
  if (!palabras.length) return null
  let total = 0
  let actual = 0
  for (const p of palabras) {
    if (p === 'mil') {
      total += (actual || 1) * 1000
      actual = 0
      continue
    }
    const v = NUMEROS[p]
    if (v === undefined) return null
    actual += v
  }
  return total + actual
}

/** «1», «01», «1o.», «dos (2)», «veinticuatro (24)»: el dígito entre paréntesis manda. */
function numeroDeTexto(txt: string): number | null {
  const par = /\(\s*(\d{1,3})\s*\)/.exec(txt)
  if (par?.[1]) return Number(par[1])
  const dig = /^\s*(\d{1,3})/.exec(txt)
  return dig?.[1] ? Number(dig[1]) : numeroEnLetras(txt)
}

function isoDe(anio: number, mes: number, dia: number): string | null {
  if (anio < 1800 || anio > 2200 || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null
  const d = new Date(Date.UTC(anio, mes - 1, dia))
  if (d.getUTCFullYear() !== anio || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null
  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

const isoCanonico = (s: string | undefined): string | undefined => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((s ?? '').trim())
  return m ? (isoDe(Number(m[1]), Number(m[2]), Number(m[3])) ?? undefined) : undefined
}

const RE_MES = /\bde\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/g
// El día a renglón antes del mes («El 01 de julio»), la palabra entre paréntesis
// («el dos (2) de julio») o el ordinal del portal («el 1o. de abril»).
const RE_DIA = /((?:\d{1,2}\s*[°ºo]?\.?)|(?:[a-z]+(?:\s+y\s+[a-z]+)?(?:\s*\(\s*\d{1,2}\s*\))?))[^a-z0-9]*$/

/** El año que sigue al mes: en dígitos o en letras («dos mil catorce (2014)»). */
function anioTras(cola: string): { anio: number; largo: number } | null {
  const salto = /^\s*(?:,\s*|de(?:l)?(?:\s+ano)?\s*)/.exec(cola)?.[0].length ?? 0
  const resto = cola.slice(salto)
  const dig = /^(\d{4})\b/.exec(resto)
  if (dig?.[1]) return { anio: Number(dig[1]), largo: salto + dig[0].length }
  const piezas = resto.split(/\s+/)
  for (let k = Math.min(5, piezas.length); k >= 1; k--) {
    const usado = piezas.slice(0, k).join(' ')
    const n = numeroEnLetras(usado)
    if (n !== null && n >= 1800 && n <= 2200) return { anio: n, largo: salto + usado.length }
  }
  return null
}

type Hallada = { readonly iso: string; readonly inicio: number; readonly fin: number }

/** La primera fecha absoluta del trozo, en las dos órdenes que publican las fuentes. */
function fechaEn(trozo: string): Hallada | null {
  const t = sinTildes(trozo).toLowerCase()
  for (const m of t.matchAll(RE_MES)) {
    const mes = MESES[m[1] ?? '']
    if (!mes || m.index === undefined) continue
    const base = Math.max(0, m.index - 44)
    const antes = t.slice(base, m.index).match(RE_DIA)
    const dia = antes?.[1] ? numeroDeTexto(antes[1]) : null
    const anio = anioTras(t.slice(m.index + m[0].length))
    if (dia !== null && anio) {
      const iso = isoDe(anio.anio, mes, dia)
      if (iso) return { iso, inicio: base + (antes?.index ?? 0), fin: m.index + m[0].length + anio.largo }
    }
    // «Diario Oficial 48489 de julio 12 de 2012»: día y año al revés, como los escribe la ficha.
    const volteada = /^\s*(\d{1,2})\s+de\s+(\d{4})\b/.exec(t.slice(m.index + m[0].length))
    if (volteada?.[1] && volteada[2]) {
      const iso = isoDe(Number(volteada[2]), mes, Number(volteada[1]))
      if (iso) return { iso, inicio: m.index, fin: m.index + m[0].length + volteada[0].length }
    }
  }
  return null
}

const sumarMeses = (base: string, meses: number): string => {
  const [a = 0, m = 1, d = 1] = base.split('-').map(Number)
  const total = m - 1 + meses
  const anio = a + Math.floor(total / 12)
  const mes = ((total % 12) + 12) % 12 + 1
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  return `${anio}-${String(mes).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`
}
const sumarDias = (base: string, dias: number): string => {
  const [a = 0, m = 1, d = 1] = base.split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10)
}

/** La fecha de publicación y la de expedición que trae la ficha, si las trae. */
export function fechasDeFicha(ficha: ReadonlyArray<string>): { publicacion?: string; expedicion?: string } {
  const valor = (campo: RegExp): string | undefined =>
    fechaEn(ficha.find((l) => campo.test(l))?.replace(campo, '') ?? '')?.iso ?? undefined
  const publicacion = valor(/^medio de publicaci[oó]n\s*:/i)
  const expedicion = valor(/^fecha de expedici[oó]n\s*:/i)
  return { ...(publicacion ? { publicacion } : {}), ...(expedicion ? { expedicion } : {}) }
}

// --- cláusulas de entrada en vigor

const VERBO = String.raw`(?:rige|rigen|regir(?:a|an|e|en|ia|ian)?|entrar(?:a|an|on)?\s+(?:en\s+vigor|en\s+vigencia|a\s+regir)|entra(?:n)?\s+(?:en\s+vigor|en\s+vigencia|a\s+regir)|(?:empezar|comenzar|principiar)(?:a|an|o|on)?\s+a\s+regir)`
const RE_VERBO = new RegExp(String.raw`\b${VERBO}\b`, 'gi')
/** La entrada en vigor dicha en prosa, sin título: el sujeto tiene que ser la norma misma y empezar oración. */
const RE_PROPIA = new RegExp(
  String.raw`(?:^|[\n.;:”"'’]\s*)(?:la\s+presente\s+ley|esta\s+ley|el\s+presente\s+codigo|el\s+presente\s+decreto|el\s+presente\s+acto\s+legislativo|el\s+presente\s+estatuto|la\s+presente\s+resolucion|el\s+presente\s+acuerdo|la\s+presente\s+ordenanza|el\s+presente\s+reglamento)\s[^.;:]{0,140}?\b${VERBO}\b`,
  'i',
)
const RE_INMEDIATA = /(su|la)\s+(publicacion|promulgacion|sancion|expedicion)/i
const RE_RELATIVA = new RegExp(
  String.raw`(?:\((\d{1,3})\)|(\d{1,3})|(${Object.keys(NUMEROS).join('|')}))\s*(?:\((\d{1,3})\)\s*)?(mes(?:es)?|anos?|dias?)\s*(?:despues\s+de|siguientes?(?:\s+(?:a|al|de))?|contados?\s+a\s+partir\s+de|de)\s+(?:su\s+|la\s+|el\s+)?(publicacion|promulgacion|sancion|expedicion|entrada\s+en\s+vigencia)`,
  'i',
)
/** Lo que frena una fecha: no es entrada en vigor sino un vencimiento. */
const RE_VENCIMIENTO = /(?:hasta|antes\s+de(?:l)?|a\s+mas\s+tardar)\s*(?:el\s+|la\s+|los\s+|las\s+)?$/i

type Clausula =
  | { readonly tipo: 'inmediata' }
  | { readonly tipo: 'fecha'; readonly iso: string }
  | { readonly tipo: 'relativa'; readonly plazo: number; readonly unidad: 'meses' | 'dias'; readonly ancla: string }
type Detectada = { readonly clausula: Clausula; readonly literal: string }

/** La determinación que el texto pone primero después del verbo, con su cita literal. */
function clausulasDe(texto: string, plano: string): Detectada[] {
  const salida: Detectada[] = []
  for (const v of plano.matchAll(RE_VERBO)) {
    const ini = v.index
    if (ini === undefined || /\bse\s+$/i.test(plano.slice(Math.max(0, ini - 3), ini))) continue
    const tras = ini + v[0].length
    // Los 280 caracteres que siguen al verbo cubren la determinación más lejana
    // medida («rige a partir del primero (1) de noviembre de 2023», con el
    // nombre del impuesto delante, ~230).
    const ventana = plano.slice(tras, tras + 280)
    const rel = RE_RELATIVA.exec(ventana)
    const inm = RE_INMEDIATA.exec(ventana)
    const fec = fechaEn(ventana)
    // Gana lo que el texto pone primero: en «rige desde su publicación, salvo el artículo 5, que rige desde el 1 de enero de 2026» cada verbo se queda con lo suyo.
    const opciones: Array<{ pos: number; fin: number; clausula: Clausula }> = []
    if (rel?.index !== undefined) {
      const n = Number(rel[1] ?? rel[2] ?? '') || numeroEnLetras(rel[3] ?? '') || Number(rel[4] ?? '')
      const palabra = rel[5] ?? ''
      if (n > 0) {
        const unidad = palabra.startsWith('dia') ? 'dias' : 'meses'
        const plazo = palabra.startsWith('ano') ? n * 12 : n
        opciones.push({ pos: rel.index, fin: tras + rel.index + rel[0].length, clausula: { tipo: 'relativa', plazo, unidad, ancla: rel[6] ?? '' } })
      }
    }
    if (inm?.index !== undefined) opciones.push({ pos: inm.index, fin: tras + inm.index + inm[0].length, clausula: { tipo: 'inmediata' } })
    if (fec && !RE_VENCIMIENTO.test(ventana.slice(Math.max(0, fec.inicio - 40), fec.inicio))) {
      opciones.push({ pos: fec.inicio, fin: tras + fec.fin, clausula: { tipo: 'fecha', iso: fec.iso } })
    }
    const elegida = opciones.sort((a, b) => a.pos - b.pos)[0]
    if (!elegida) continue
    // La cita arranca en el inicio de la oración, y en el verbo si el sujeto ocupa más de 200 caracteres.
    const corte = Math.max(plano.lastIndexOf('.', ini - 1), plano.lastIndexOf(';', ini - 1), plano.lastIndexOf('\n', ini - 1))
    const desde = elegida.fin - (ini - corte) > 200 ? ini : corte + 1
    salida.push({ clausula: elegida.clausula, literal: colapsarEspacios(texto.slice(desde, elegida.fin)) })
  }
  return salida
}

/** El título de un artículo («Vigencia», «Vigencias y derogatorias»…) o nada. */
function esDeVigencia(texto: string): boolean {
  const t = sinTildes(/[.:]\s+([^.\n]{1,90})/.exec(texto.slice(0, 200))?.[1] ?? '').toLowerCase().trim()
  return (
    /^(?:la\s+)?(?:entrada\s+en\s+)?vigencia?s?$/.test(t) ||
    /^vigencias?\s+(?:y|e)\s+derogatorias?$/.test(t) ||
    /^derogatorias?\s+(?:y|e)\s+vigencias?$/.test(t) || /(?:^|\s)y\s+vigencias?$/.test(t)
  )
}

const clave = (c: Clausula): string =>
  c.tipo === 'inmediata' ? 'inmediata' : c.tipo === 'fecha' ? `fecha:${c.iso}` : `relativa:${c.plazo}:${c.unidad}`

type Anclas = { readonly publicacion: string | undefined; readonly expedicion: string | undefined }
type Evaluada =
  | { readonly estado: 'cumplida' }
  | { readonly estado: 'indeterminada' }
  | { readonly estado: 'pendiente'; readonly desde: string; readonly literal: string }

function evaluar(d: Detectada, anclas: Anclas, hoy: string): Evaluada {
  const c = d.clausula
  if (c.tipo === 'inmediata') return { estado: 'cumplida' }
  if (c.tipo === 'fecha') return c.iso > hoy ? { estado: 'pendiente', desde: c.iso, literal: d.literal } : { estado: 'cumplida' }
  const base = c.ancla === 'publicacion' ? (anclas.publicacion ?? anclas.expedicion) : (anclas.expedicion ?? anclas.publicacion)
  if (!base) return { estado: 'indeterminada' }
  const desde = c.unidad === 'dias' ? sumarDias(base, c.plazo) : sumarMeses(base, c.plazo)
  return desde > hoy ? { estado: 'pendiente', desde, literal: d.literal } : { estado: 'cumplida' }
}

/** La nota con la que algunas normas cierran y que sí trae la fecha de publicación. */
function fechaEnNota(texto: string): string | undefined {
  const m = /nota:\s*publicad[oa]\s+en\s+el\s+diario\s+oficial[^\n]{0,140}/i.exec(sinTildes(texto))
  return m?.[0] ? (fechaEn(m[0])?.iso ?? undefined) : undefined
}

/**
 * Clasifica la entrada en vigor de `texto` a la fecha `hoy`. No hace E/S.
 * Ejemplo: `vacanciaDe('Artículo 5. Vigencia. La presente ley regirá seis (6) meses después de su promulgación.', { publicacion: '2016-07-29', hoy: new Date('2016-12-01') })`
 * devuelve `{ tipo: 'aun_no_rige', desde: '2017-01-29', clausula: 'La presente ley regirá seis (6) meses después de su promulgación' }`.
 */
export function vacanciaDe(texto: string, opciones: Opciones = {}): Vacancia {
  const hoy = fechaBogota(opciones.hoy ?? new Date())
  const detectadas: Detectada[] = []
  for (const bloque of segmentar(texto).bloques) {
    const plano = sinTildes(bloque.texto)
    if (!esDeVigencia(bloque.texto) && !RE_PROPIA.test(plano)) continue
    detectadas.push(...clausulasDe(bloque.texto, plano))
  }
  if (!detectadas.length) return { tipo: 'no_consta' }

  const relativa = detectadas.some((d) => d.clausula.tipo === 'relativa')
  const anclas: Anclas = {
    publicacion: isoCanonico(opciones.publicacion) ?? (relativa ? fechaEnNota(texto) : undefined),
    expedicion: isoCanonico(opciones.expedicion) ?? isoCanonico(opciones.publicacion),
  }
  const vistas = new Set<string>()
  const evaluadas: Evaluada[] = []
  for (const d of detectadas) {
    const k = clave(d.clausula)
    if (vistas.has(k)) continue
    vistas.add(k)
    evaluadas.push(evaluar(d, anclas, hoy))
  }

  const pendientes = evaluadas
    .filter((e): e is Extract<Evaluada, { estado: 'pendiente' }> => e.estado === 'pendiente')
    .sort((a, b) => a.desde.localeCompare(b.desde))
  const primera = pendientes[0]
  if (!primera) return evaluadas.some((e) => e.estado === 'indeterminada') ? { tipo: 'no_consta' } : { tipo: 'rige' }
  const tipo = evaluadas.every((e) => e.estado === 'pendiente') ? 'aun_no_rige' : 'aun_no_rige_en_parte'
  return { tipo, desde: primera.desde, clausula: primera.literal }
}
