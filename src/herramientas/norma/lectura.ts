import { enCascada } from '../../fuentes/normas/cascada.ts'
import { fuenteDeRef, leerRef } from '../../fuentes/normas/registro.ts'
import { articulo, articulo as articuloDelSenado, BASE_SENADO } from '../../fuentes/senado/index.ts'
import * as suin from '../../fuentes/suin/index.ts'
import { destinoSenadoPedido } from './senado_pedido.ts'
import { conNumeralesDe, leerEscaneo, numeralesAusentes, tramoVisible, vista } from './vista.ts'
import { recorrido } from './listado.ts'
import { enLineas, type PedidoLectura } from './pedido.ts'
import { Memoria } from '../../nucleo/cache/memoria.ts'
import { fechaBogota, mesDe, NOMBRES_DE_MES } from '../../nucleo/fecha.ts'
import { nombreCanonico, lineaDeNivel } from '../../nucleo/norma/cita_oficial.ts'
import { type Codigo, codigoDe, equivalencia, referencia } from '../../nucleo/norma/codigos.ts'
import { type ConsultaNorma, type Hallazgo, type Identidad, type Ref, refATexto, refDeTexto, type Lectura } from '../../nucleo/norma/fuente.ts'
import { articulosPorNumero, type Bloque, buscarBloques, type Documento, numeroDeRotulo, segmentar, segmentarDoctrina } from '../../nucleo/norma/documento.ts'
import { esNumeracionNacional, identidadDeTitulo, publicacionIncoherente } from '../../nucleo/norma/identidad.ts'
import { colapsarEspacios, sinTildes } from '../../nucleo/parse/texto.ts'
import { avisoPaginasSinTexto } from '../../nucleo/pdf/ilegibles.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { type Contenido, soloTexto } from '../../nucleo/respuesta/contenido.ts'
import { advertenciasVigencia } from '../../nucleo/parse/vigencia.ts'

const CIERRE = [
  'Las notas de vigencia, modificaciones y jurisprudencia del artículo están en el enlace (son de su editor y no se reproducen).',
  'La Secretaría del Senado solo sirve HTTP sin cifrar: este texto viajó sin autenticar. Contrástalo en el enlace antes de citarlo.',
]
const TACHADOS = 'Lo que va entre ~~ ~~ está tachado en el portal (inexequible o derogado): no lo cites como vigente.'

async function vigencia(c: Codigo): Promise<string> {
  if (c.tipo === 'constitucion') return 'Estado de vigencia: no consta en SUIN-Juriscol (la Constitución Política no tiene ficha en ese índice).'
  if (!activa('suin')) return `Estado de vigencia: ${avisoApagada('suin')}`
  const f = await suin.ficha(c.tipo, c.numero, c.anio)
  if (f.ok) return `Estado de vigencia de la norma según SUIN-Juriscol (ficha consultada hoy): ${f.ficha.estado || 'no lo publica'} — ${f.ficha.url}`
  return `Estado de vigencia: no consta (${f.razon === 'no-consta' ? 'SUIN-Juriscol no tiene ficha' : 'SUIN-Juriscol no responde; reintenta en unos minutos'}).`
}

/** Un código que se lee del Senado, artículo por artículo. */
async function leerDelSenado(codigo: Codigo & { readonly senado: string }, articulos: ReadonlyArray<string>): Promise<string> {
  const indice = `${BASE_SENADO}/${codigo.senado}.html`
  const cita = referencia(codigo)
  const cabecera = codigo.tipo === 'constitucion' ? cita : `${cita} — ${codigo.nombre}\n${equivalencia(codigo, cita)}`
  if (!activa('senado')) return `${cabecera}\n${avisoApagada('senado')} Consúltalo en la edición oficial.`
  if (!articulos.length) return `${cabecera}\n«${codigo.nombre}» se lee artículo por artículo: indica articulos, por ejemplo articulos=["946"].\nURL: ${indice}`
  // Dos portales: la ficha de SUIN no espera a los artículos ni al revés.
  const pendiente = vigencia(codigo)
  const partes: string[] = []
  let leidos = 0
  let fuentePrevia = ''
  for (const numero of articulos) {
    const r = await articulo(codigo.senado, numero)
    if (!r.ok) {
      partes.push(
        r.razon === 'no-existe'
          ? `No encontré el artículo ${numero} (${r.detalle}). ${codigo.tipo === 'constitucion' && /transitorio/i.test(numero) ? `Los transitorios se leen del Gestor: ref="gestor:4125", articulos=["${numero}"]` : `El texto está en ${indice}`}.`
          : `No pude leer el artículo ${numero}: ${r.detalle}. Esto NO significa que no exista; léelo en ${indice}.`,
      )
      continue
    }
    leidos++
    const fuente = `Fuente: Secretaría del Senado${r.actualizacion ? `. Última actualización: ${r.actualizacion}` : ''}`
    partes.push(`${fuente === fuentePrevia ? '' : `${fuente}\n`}URL: ${r.url}\n\n${r.texto}`)
    fuentePrevia = fuente
  }
  const cuerpo = partes.join('\n\n')
  if (!leidos) return `${cabecera}\n${cuerpo}`
  return `${cabecera}\n${await pendiente}\n${cuerpo}\n\n${[...(cuerpo.includes('~~') ? [TACHADOS] : []), ...CIERRE].join('\n')}`
}

type Vacancia = { readonly desde: string; readonly clausula: string; readonly enParte: boolean }

const NUMEROS: Record<string, number> = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26,
  veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70,
  ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500,
  seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900,
}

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

function numeroDeTexto(txt: string): number | null {
  const par = /\(\s*(\d{1,3})\s*\)/.exec(txt)
  if (par?.[1]) return Number(par[1])
  const dig = /^\s*(\d{1,3})/.exec(txt)
  return dig?.[1] ? Number(dig[1]) : numeroEnLetras(txt)
}

function isoDe(anio: number, mes: number, dia: number): string | undefined {
  const d = new Date(Date.UTC(anio, mes - 1, dia))
  return anio >= 1800 && anio <= 2200 && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia ? d.toISOString().slice(0, 10) : undefined
}

const RE_MES = /\bde\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/g
const RE_DIA = /((?:\d{1,2}\s*[°ºo]?\.?)|(?:[a-z]+(?:\s+y\s+[a-z]+)?(?:\s*\(\s*\d{1,2}\s*\))?))[^a-z0-9]*$/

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

function fechaEn(trozo: string): Hallada | undefined {
  const t = sinTildes(trozo).toLowerCase()
  for (const m of t.matchAll(RE_MES)) {
    const mes = mesDe(m[1] ?? '')
    if (!mes || m.index === undefined) continue
    const base = Math.max(0, m.index - 44)
    const antes = t.slice(base, m.index).match(RE_DIA)
    const dia = antes?.[1] ? numeroDeTexto(antes[1]) : null
    const anio = anioTras(t.slice(m.index + m[0].length))
    if (dia !== null && anio) {
      const iso = isoDe(anio.anio, mes, dia)
      if (iso) return { iso, inicio: base + (antes?.index ?? 0), fin: m.index + m[0].length + anio.largo }
    }
    const volteada = /^\s*(\d{1,2})\s+de\s+(\d{4})\b/.exec(t.slice(m.index + m[0].length))
    if (volteada?.[1] && volteada[2]) {
      const iso = isoDe(Number(volteada[2]), mes, Number(volteada[1]))
      if (iso) return { iso, inicio: m.index, fin: m.index + m[0].length + volteada[0].length }
    }
  }
  return undefined
}

/** La fecha de base más un plazo; un mes corto se queda en su último día. */
function sumar(base: string, { plazo, unidad }: { readonly plazo: number; readonly unidad: 'meses' | 'dias' }): string {
  const [a = 0, m = 1, d = 1] = base.split('-').map(Number)
  const [mes, dia] = unidad === 'dias' ? [m - 1, d + plazo] : [m - 1 + plazo, Math.min(d, new Date(Date.UTC(a, m + plazo, 0)).getUTCDate())]
  return new Date(Date.UTC(a, mes, dia)).toISOString().slice(0, 10)
}

function fechaDeFicha(ficha: ReadonlyArray<string>, campo: RegExp): string | undefined {
  const linea = ficha.find((l) => campo.test(l))
  return linea && fechaEn(linea.replace(campo, ''))?.iso
}

const VERBO = String.raw`(?:rige|rigen|regir(?:a|an|e|en|ia|ian)?|entrar(?:a|an|on)?\s+(?:en\s+vigor|en\s+vigencia|a\s+regir)|entra(?:n)?\s+(?:en\s+vigor|en\s+vigencia|a\s+regir)|(?:empezar|comenzar|principiar)(?:a|an|o|on)?\s+a\s+regir)`
const RE_VERBO = new RegExp(String.raw`\b${VERBO}\b`, 'gi')
const RE_PROPIA = new RegExp(
  String.raw`(?:^|[\n.;:”"'’]\s*)(?:la\s+presente\s+ley|esta\s+ley|el\s+presente\s+codigo|el\s+presente\s+decreto|el\s+presente\s+acto\s+legislativo|el\s+presente\s+estatuto|la\s+presente\s+resolucion|el\s+presente\s+acuerdo|la\s+presente\s+ordenanza|el\s+presente\s+reglamento)\s[^.;:]{0,140}?\b${VERBO}\b`,
  'i',
)
// Lo que tiene todo artículo con cláusula: descarta los demás sin quitarles las tildes.
const RE_VIGENCIA = /\br[ií]ge|\bregir|vigen|vigor/i
const RE_SUJETO = /presente|esta\s+ley/i
const RE_INMEDIATA = /(su|la)\s+(publicacion|promulgacion|sancion|expedicion)/i
const RE_RELATIVA = new RegExp(
  String.raw`(?:\((\d{1,3})\)|(\d{1,3})|(${Object.keys(NUMEROS).join('|')}))\s*(?:\((\d{1,3})\)\s*)?(mes(?:es)?|anos?|dias?)\s*(?:despues\s+de|siguientes?(?:\s+(?:a|al|de))?|contados?\s+a\s+partir\s+de|de)\s+(?:su\s+|la\s+|el\s+)?(publicacion|promulgacion|sancion|expedicion|entrada\s+en\s+vigencia)`,
  'i',
)
const RE_VENCIMIENTO = /(?:hasta|antes\s+de(?:l)?|a\s+mas\s+tardar)\s*(?:el\s+|la\s+|los\s+|las\s+)?$/i

type Clausula =
  | { readonly tipo: 'inmediata' }
  | { readonly tipo: 'fecha'; readonly iso: string }
  | { readonly tipo: 'relativa'; readonly plazo: number; readonly unidad: 'meses' | 'dias'; readonly ancla: string }
type Detectada = { readonly clausula: Clausula; readonly literal: string }

function clausulasDe(texto: string, plano: string): Detectada[] {
  const salida: Detectada[] = []
  for (const v of plano.matchAll(RE_VERBO)) {
    const ini = v.index
    if (ini === undefined || /\bse\s+$/i.test(plano.slice(Math.max(0, ini - 3), ini))) continue
    const tras = ini + v[0].length
    const ventana = plano.slice(tras, tras + 280)
    const rel = RE_RELATIVA.exec(ventana)
    const inm = RE_INMEDIATA.exec(ventana)
    const fec = fechaEn(ventana)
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
    const corte = Math.max(plano.lastIndexOf('.', ini - 1), plano.lastIndexOf(';', ini - 1), plano.lastIndexOf('\n', ini - 1))
    const desde = elegida.fin - (ini - corte) > 200 ? ini : corte + 1
    salida.push({ clausula: elegida.clausula, literal: colapsarEspacios(texto.slice(desde, elegida.fin)) })
  }
  return salida
}

function esDeVigencia(texto: string): boolean {
  const t = sinTildes(/[.:]\s+([^.\n]{1,90})/.exec(texto.slice(0, 200))?.[1] ?? '').toLowerCase().trim()
  return (
    /^(?:la\s+)?(?:entrada\s+en\s+)?vigencia?s?$/.test(t) ||
    /^vigencias?\s+(?:y|e)\s+derogatorias?$/.test(t) ||
    /^derogatorias?\s+(?:y|e)\s+vigencias?$/.test(t) || /(?:^|\s)y\s+vigencias?$/.test(t)
  )
}

type Anclas = { readonly publicacion: string | undefined; readonly expedicion: string | undefined }

/** Desde cuándo rige una cláusula: `''` si ya rige al publicarse y `undefined` si falta la fecha de la que cuenta. */
function inicioDe(c: Clausula, { publicacion, expedicion }: Anclas): string | undefined {
  if (c.tipo === 'inmediata') return ''
  if (c.tipo === 'fecha') return c.iso
  const base = c.ancla === 'publicacion' ? (publicacion ?? expedicion) : (expedicion ?? publicacion)
  return base && sumar(base, c)
}

function anclasDe(ficha: ReadonlyArray<string>, texto: string, hayPlazo: boolean): Anclas {
  const publicada = fechaDeFicha(ficha, /^medio de publicaci[oó]n\s*:/i)
  const nota = hayPlazo ? /nota:\s*publicad[oa]\s+en\s+el\s+diario\s+oficial[^\n]{0,140}/i.exec(sinTildes(texto))?.[0] : undefined
  return { publicacion: publicada ?? (nota && fechaEn(nota)?.iso), expedicion: fechaDeFicha(ficha, /^fecha de expedici[oó]n\s*:/i) ?? publicada }
}

function clausulasDeVigencia({ texto }: Bloque): Detectada[] {
  if (!RE_VIGENCIA.test(texto)) return []
  const titulada = esDeVigencia(texto)
  if (!titulada && !RE_SUJETO.test(texto)) return []
  const plano = sinTildes(texto)
  return titulada || RE_PROPIA.test(plano) ? clausulasDe(texto, plano) : []
}

const halladas = new WeakMap<ReadonlyArray<Bloque>, ReadonlyArray<Detectada>>()

/** La vacancia que declara la propia norma, si a hoy no rige toda o en parte; nada si rige o no consta. */
function vacanciaDe(bloques: ReadonlyArray<Bloque>, texto: string, ficha: ReadonlyArray<string>): Vacancia | undefined {
  const detectadas = halladas.get(bloques) ?? bloques.flatMap(clausulasDeVigencia)
  halladas.set(bloques, detectadas)
  if (!detectadas.length) return undefined
  const hoy = fechaBogota()
  const anclas = anclasDe(ficha, texto, detectadas.some((d) => d.clausula.tipo === 'relativa'))
  const inicios = detectadas.map((d) => ({ desde: inicioDe(d.clausula, anclas), clausula: d.literal }))
  const pendientes = inicios.filter((x): x is { desde: string; clausula: string } => x.desde !== undefined && x.desde > hoy)
  const [primera] = pendientes.sort((a, b) => a.desde.localeCompare(b.desde))
  return primera && { ...primera, enParte: pendientes.length < inicios.length }
}

const CANDIDATAS = 10
const MAXIMO_COMPLETADOS = 5

export const VIGENCIA_SIN_SUIN = 'Vigencia: no consta (SUIN no disponible).'

type Vigencia = { readonly completa: string; readonly compacta: string }

type Cargada = { readonly lectura: Lectura; readonly documento: Documento; readonly fuente: string; readonly identidad?: Identidad; readonly vigencia?: Vigencia }

export type NormaCargada = Cargada & { readonly ref: string; readonly titulo: string; readonly nivel?: string; readonly estado?: string; readonly avisos: ReadonlyArray<string> }

const guardadas = new Memoria<Cargada>({ entradas: 32, peso: 8_000_000, medir: (c) => c.lectura.texto.length })

async function vigenciaDe(ref: Ref, i: Identidad | undefined): Promise<Vigencia | undefined> {
  if (ref.fuente !== 'gestor' || !i || !esNumeracionNacional(i.tipo) || i.tipo.startsWith('constitucion')) return undefined
  if (!activa('suin')) return { completa: `Estado de vigencia: ${avisoApagada('suin')}`, compacta: 'Vigencia: no consta (SUIN desactivada por FUENTES).' }
  const f = await suin.ficha(i.tipo, i.numero, i.anio)
  if (f.ok) {
    const linea = `Estado de vigencia según SUIN-Juriscol (ficha consultada hoy): ${f.ficha.estado || 'SUIN no publica el estado de esta norma'} — ${f.ficha.url}`
    return { completa: linea, compacta: linea }
  }
  if (f.razon === 'ficha-caida') {
    return { completa: 'Estado de vigencia: no consta (SUIN-Juriscol no responde; reintenta en unos minutos). No significa que la norma carezca de estado.', compacta: VIGENCIA_SIN_SUIN }
  }
  return {
    completa: 'Estado de vigencia: no consta (SUIN-Juriscol no tiene ficha de esta norma). No concluyas que rige ni que está derogada.',
    compacta: 'Vigencia: no consta (SUIN-Juriscol no tiene ficha de esta norma).',
  }
}

const DOCTRINA = /^\s*(?:concepto|oficio|doctrina)\b/i

async function descargar(ref: Ref, pista: Identidad | undefined): Promise<Cargada> {
  const [{ lectura, fuente }, adelantada] = await Promise.all([leerRef(ref), vigenciaDe(ref, pista)])
  const identidad = identidadDeTitulo(lectura.titulo)
  return { lectura, documento: (DOCTRINA.test(lectura.titulo) ? segmentarDoctrina : segmentar)(lectura.texto), fuente: fuente.nombre, identidad, vigencia: adelantada ?? (await vigenciaDe(ref, identidad)) }
}

async function cargar(ref: Ref, hallazgo: Hallazgo | undefined, avisos: ReadonlyArray<string>): Promise<NormaCargada> {
  const clave = refATexto(ref)
  const c = guardadas.obtener(clave) ?? guardadas.poner(clave, await descargar(ref, hallazgo?.identidad))
  const nivel = c.identidad?.tipo ?? hallazgo?.identidad?.tipo
  return { ...c, ref: clave, titulo: hallazgo?.titulo ?? c.lectura.titulo, nivel, identidad: c.identidad ?? hallazgo?.identidad, estado: hallazgo?.estado, avisos }
}

export type Destino = { readonly norma: NormaCargada } | { readonly senado: Codigo & { readonly senado: string } } | { readonly lista: string } | { readonly vacio: string }

const descripcionDe = (c: ConsultaNorma): string =>
  [c.tipo ? `${/^(?:decreto|acto|acuerdo|concepto|oficio|estatuto|c[oó]digo|auto|documento|reglamento)/i.test(c.tipo) ? 'el' : 'la'} ${c.tipo}` : 'la norma', c.numero, c.anio && `de ${c.anio}`, c.institucion && `(${c.institucion})`].filter(Boolean).join(' ')

/** La norma que identifica el pedido, ya cargada; si coinciden varias, la lista para elegir. */
export async function destinoDe(p: PedidoLectura): Promise<Destino> {
  if ('ref' in p.via) {
    const ref = refDeTexto(p.via.ref)
    const { clave, nombre } = fuenteDeRef(ref)
    if (!activa(clave)) return { vacio: `${avisoApagada(clave, nombre)}\n\nNo se consultó la fuente de la ref ${p.via.ref}.` }
    return { norma: await cargar(ref, undefined, p.avisos) }
  }
  const { consulta, codigo } = p.via
  if (codigo?.senado) return { senado: { ...codigo, senado: codigo.senado } }
  const delSenado = await destinoSenadoPedido(consulta, p.avisos, cargar, descripcionDe)
  if (delSenado) return delSenado
  const r = await enCascada(consulta, CANDIDATAS)
  const unicas = [...new Map(r.hallazgos.map((h) => [refATexto(h.ref), h])).values()]
  const [primera] = unicas
  if (!primera) return { vacio: `No encontré ${descripcionDe(consulta)}.\n${recorrido(r)}\n\nEsto no prueba que no exista: ${r.fallos.length ? 'reintenta más tarde, porque no respondieron todas las fuentes; SUIN-Juriscol es la que más normas antiguas cubre' : 'revisa número y año, o indica institucion'}.` }
  if (unicas.length > 1) {
    const mostradas = unicas.slice(0, p.candidatas).map((h) => `- ${h.titulo}\n  ref: ${refATexto(h.ref)}\n  ${h.url}`)
    const resto = mostradas.length < unicas.length && `(Se muestran ${mostradas.length}; sube limite para ver más.)`
    return { lista: `${recorrido(r)}\n\n${enLineas(`Hay ${unicas.length} normas que coinciden; no elijo por ti. Repite con la ref de la que buscas:`, ...mostradas, resto)}` }
  }
  const avisos = [...(codigo ? [equivalencia(codigo, primera.titulo)] : []), ...r.notas, ...r.fallos.map((f) => `No se pudo consultar: ${f}`)]
  return { norma: await cargar(primera.ref, primera, avisos) }
}

function avisoDeVacancia({ lectura, documento }: NormaCargada): string {
  const v = vacanciaDe(documento.bloques, lectura.texto, lectura.ficha)
  if (!v) return ''
  const [anio = '', mes = '', dia = ''] = v.desde.split('-')
  return `${v.enParte ? 'PARTE DE ESTA NORMA ' : ''}AÚN NO RIGE según su cláusula de vigencia: «${v.clausula}» (desde el ${Number(dia)} de ${NOMBRES_DE_MES[Number(mes) - 1]} de ${anio}).`
}

function avisoCompacto(aviso: string, vigencia: string | undefined): string {
  const fallo = /^No se pudo consultar: ([^(]+?)\s*\(/.exec(aviso)?.[1]
  if (!fallo) return aviso
  return vigencia === VIGENCIA_SIN_SUIN && fallo.includes('SUIN') ? '' : `No se pudo consultar: ${fallo}.`
}

const DECRETO_CON_FUERZA = /^decreto (?:ley|legislativo|con fuerza de ley)$/

function llevaAvisoDeReformas({ ref, identidad: i, titulo, lectura }: NormaCargada): boolean {
  if (!ref.startsWith('gestor:') || !i) return false
  if (i.tipo === 'ley' || DECRETO_CON_FUERZA.test(i.tipo)) return true
  return i.tipo === 'decreto' && /[úu]nico reglamentario/i.test(`${titulo}\n${lectura.titulo}\n${lectura.texto.slice(0, 2000)}`)
}

// El Gestor sirve leyes sin reformas posteriores (Ley 100 de 1993, arts. 18 y 33 sin la 797 de 2003; medido el 2026-12-29).
function avisoDeReformas(n: NormaCargada): string {
  if (!llevaAvisoDeReformas(n) || !n.identidad) return ''
  const i = n.identidad
  // El Senado compila las leyes desde 1992; de las anteriores solo consta la página de los códigos.
  const archivo = codigoDe(i.tipo, i.numero, i.anio)?.senado ?? (i.tipo === 'ley' && Number(i.anio) >= 1992 ? `ley_${i.numero.padStart(4, '0')}_${i.anio}` : '')
  const aviso = 'El texto del Gestor puede no incorporar reformas posteriores: que un artículo no traiga notas no significa que no haya cambiado.'
  return archivo ? `${aviso} Contrástalo en la Secretaría del Senado: ${BASE_SENADO}/${archivo}.html` : aviso
}

/** El cuerpo con la procedencia: cabecera entera si se pide; si no, lo crítico arriba y una línea al pie. */
function componer(n: NormaCargada, completa: boolean, ...partes: ReadonlyArray<string>): string {
  const { lectura, vigencia, estado } = n
  const vacancia = avisoDeVacancia(n)
  const fechas = publicacionIncoherente(n.identidad?.anio, lectura.ficha, lectura.texto) ?? undefined
  const titulo = nombreCanonico(n.titulo)
  const constitucionAnterior = /^Constitución Política de \d/.test(titulo)
  if (!completa) {
    const deFicha = lectura.ficha.filter((l) => /^Estado\b/.test(l))
    const publicada = vigencia?.compacta ?? (constitucionAnterior ? 'Vigencia: no consta.' : undefined)
    const criticos = [vacancia, fechas, estado && `Estado: ${estado}`, ...deFicha, publicada, ...n.avisos.map((a) => avisoCompacto(a, vigencia?.compacta))]
    return enLineas(...criticos, ...partes, avisoDeReformas(n), `${titulo.includes(n.fuente) ? titulo : `${titulo} — ${n.fuente}`} — ${n.ref.endsWith(lectura.url) ? '' : `${lectura.url} — `}ref: ${n.ref}`)
  }
  const { cita } = lectura
  return `${enLineas(
    titulo,
    `Fuente: ${n.fuente}`,
    `URL: ${lectura.url}`,
    `ref: ${n.ref}`,
    cita && `Cita oficial: ${cita.cita}${cita.faltan.length ? ` (no consta en la ficha: ${cita.faltan.join(', ')})` : ''}`,
    constitucionAnterior ? 'Nivel: constitución anterior a la de 1991, cuyo artículo 380 derogó «la Constitución hasta ahora vigente».' : lineaDeNivel(n.nivel),
    estado && `Estado: ${estado}`,
    vigencia?.completa,
    ...lectura.ficha,
    vacancia,
    fechas,
    avisoDeReformas(n),
    ...n.avisos,
  )}\n${enLineas(...partes)}`
}

/** La norma entera para guardarla: cabecera con la vigencia publicada, texto publicado y notas de la fuente. */
export function documentoCompleto(n: NormaCargada): string {
  const { texto, sinTexto, notas = [] } = n.lectura
  const dichas = notas.map(({ articulo, nota }) => `Nota de la fuente${articulo && `, ${articulo}`}: ${nota}`)
  return componer(n, true, ...advertenciasVigencia(texto), sinTexto ?? '', texto, ...dichas)
}

/** Lo que registra SUIN sobre la norma; un vacío suyo no prueba que nadie la haya afectado. */
async function providenciasSobre(i: Identidad | undefined): Promise<string> {
  const no = 'No lo concluyas como que ninguna providencia la ha afectado: SUIN anota lo que anota.'
  if (!activa('suin')) return `Providencias en SUIN-Juriscol: ${avisoApagada('suin')}`
  if (!i) return 'Providencias en SUIN-Juriscol: no se consultó porque el título de esta norma no declara tipo, número y año, y SUIN indexa por esos tres campos.'
  if (!esNumeracionNacional(i.tipo)) {
    return `Providencias en SUIN-Juriscol: no se consultó. SUIN busca por la numeración nacional y esta norma es un(a) «${i.tipo}», que se numera por entidad.`
  }
  const f = await suin.ficha(i.tipo, i.numero, i.anio)
  if (!f.ok) {
    return f.razon === 'no-consta'
      ? `Providencias en SUIN-Juriscol: no consta. SUIN no tiene ficha de esta norma, así que no publica qué providencias registra. ${no}`
      : `Providencias en SUIN-Juriscol: no consta; SUIN no respondió (${f.detalle}). No es que la norma no tenga jurisprudencia.`
  }
  const d = await suin.documento(f.ficha.id)
  if (!d) return `Providencias en SUIN-Juriscol: SUIN tiene ficha de esta norma (${f.ficha.url}) pero no publica su documento, así que no consta qué providencias registra. ${no}`
  if (!d.jurisprudencia.length) return `Providencias en SUIN-Juriscol: no registra ninguna en la ficha de esta norma (${d.url}). ${no}`
  const lineas = d.jurisprudencia.map((a) => `- ${a.por || '(sin identificar en el portal)'}${a.articulo ? ` (${a.articulo})` : ''}: ${a.accion || 'efecto no publicado'}`)
  return `Providencias que SUIN-Juriscol registra sobre esta norma (${lineas.length}, de su ficha en ${d.url}):\n${lineas.join('\n')}\n\nEs lo que el índice de SUIN anota como afectación de la norma, copiado tal cual; no se deduce vigencia. Para el texto de una, búscala con jurisprudencia por su tipo, número y año.`
}

/** Los bloques que la respuesta va a enseñar. */
function porMostrar({ bloques }: Documento, p: PedidoLectura): ReadonlyArray<Bloque> {
  if (p.articulos.length) return p.articulos.flatMap((a) => articulosPorNumero(bloques, a))
  const visibles = new Set(tramoVisible(p.buscar ? buscarBloques(bloques, p.buscar, { exacto: p.exacto, leer: (b) => b }) : bloques, p).elegidos.map((b) => b.rotulo))
  return bloques.filter((b) => visibles.has(b.rotulo))
}

/** Los artículos a los que la fuente les come un numeral lo reciben del Senado, marcado; el resto sigue siendo el de la fuente. */
async function completarDelSenado(n: NormaCargada, p: PedidoLectura): Promise<{ readonly norma: NormaCargada; readonly notas: ReadonlyArray<string> }> {
  const { identidad: i, documento } = n
  const archivo = i && codigoDe(i.tipo, i.numero, i.anio)?.senado
  if (!archivo) return { norma: n, notas: [] }
  const candidatos = porMostrar(documento, p)
  const completados = new Map<Bloque, string>()
  const notas: string[] = []
  for (const b of candidatos.filter((c) => numeralesAusentes(c.texto).length).slice(0, MAXIMO_COMPLETADOS)) {
    const faltan = numeralesAusentes(b.texto)
    const cual = `${n.fuente} publica el ${b.rotulo} sin su numeral ${faltan.join(', ')}`
    if (!activa('senado')) {
      notas.push(`${cual} y no se completó: ${avisoApagada('senado')}`)
      continue
    }
    const r = await articuloDelSenado(archivo, numeroDeRotulo(b.rotulo))
    const texto = r.ok && conNumeralesDe(b.texto, r.texto, faltan)
    if (!r.ok || !texto) continue
    completados.set(b, texto)
    notas.push(`${cual}; se le añadió, marcado, el de la Secretaría del Senado (${r.url}). El resto es el texto de ${n.fuente}: las dos fuentes pueden diferir, contrástalas antes de citarlo.`)
  }
  const bloques = documento.bloques.map((b) => ({ ...b, texto: completados.get(b) ?? b.texto }))
  return { norma: completados.size ? { ...n, documento: { ...documento, bloques } } : n, notas }
}

/** Los campos de lectura que el pedido trae, para decir cuáles no se usaron. */
function puestos(p: PedidoLectura, campos: ReadonlyArray<'articulos' | 'buscar' | 'seccion' | 'desde' | 'cabecera' | 'exacto' | 'paragrafos' | 'notas'>): string {
  const pone = { articulos: p.articulos.length, buscar: p.buscar, seccion: p.seccion, desde: p.desde, cabecera: p.cabecera, exacto: p.exacto, paragrafos: p.paragrafos.clase !== 'todos', notas: p.notas !== 'resumen' }
  return campos.filter((c) => pone[c]).join(', ')
}

async function sinTexto(n: NormaCargada, p: PedidoLectura, motivo: string): Promise<Contenido> {
  const { url, urlPdf } = n.lectura
  // Las páginas como imagen mostrarían las cédulas que esta fuente oculta en el texto.
  if (n.lectura.censurada) return soloTexto(componer(n, p.cabecera, motivo, 'Este documento puede traer datos personales y es un escaneo: sus páginas no se envían como imagen porque no se pueden ocultar. Ábrelo en el enlace.'))
  const sobran = puestos(p, ['articulos', 'buscar', 'seccion', 'paragrafos'])
  const ignorado = sobran && `Se ignoró ${sobran}: un PDF escaneado se entrega por páginas y no se puede buscar ni recortar por artículo.`
  const escaneo: Awaited<ReturnType<typeof leerEscaneo>> = urlPdf || /\.pdf($|[?#])/i.test(url) ? await leerEscaneo(urlPdf ?? url, n.ref, p) : { nada: true }
  if ('imagenes' in escaneo) return { texto: componer(n, p.cabecera, ignorado, escaneo.texto), imagenes: escaneo.imagenes }
  return soloTexto(componer(n, p.cabecera, ignorado, motivo, 'fallo' in escaneo ? `(Las páginas no se pudieron entregar como imágenes: ${escaneo.fallo}.)` : ''))
}

export async function escribirLectura(p: PedidoLectura): Promise<Contenido & { readonly esLista?: true }> {
  const destino = await destinoDe(p)
  if ('lista' in destino) return { ...soloTexto(destino.lista), esLista: true }
  if ('vacio' in destino) return soloTexto(destino.vacio)
  if ('senado' in destino) {
    const sobran = puestos(p, ['buscar', 'seccion', 'desde', 'cabecera', 'exacto', 'paragrafos', 'notas'])
    const ignorado = sobran && `Se ignoró ${sobran}: este código se lee del Senado artículo por artículo, tal como lo publica.\n`
    return soloTexto(`${ignorado && `${ignorado}\n`}${enLineas(lineaDeNivel(destino.senado.tipo), await leerDelSenado(destino.senado, p.articulos))}`)
  }
  const n = destino.norma
  if (p.seccion === 'jurisprudencia') {
    const sobran = puestos(p, ['articulos', 'buscar', 'desde'])
    const ignorado = sobran && `Se ignoró ${sobran}: seccion="jurisprudencia" lista lo que SUIN registra y no lee el texto.`
    return soloTexto(componer(n, p.cabecera, ignorado, await providenciasSobre(n.identidad)))
  }
  const { lectura } = n
  if (lectura.sinTexto) return sinTexto(n, p, lectura.sinTexto)
  const sinLeer = lectura.ilegibles ? avisoPaginasSinTexto(lectura.ilegibles, (pagina) => `${lectura.urlPdf ?? lectura.url}#page=${pagina}`) : ''
  const { norma, notas } = p.seccion ? { norma: n, notas: [] } : await completarDelSenado(n, p)
  return soloTexto(componer(n, p.cabecera, sinLeer, ...notas, vista({ ...norma, tipo: n.identidad?.tipo }, { ...p, ref: n.ref })))
}
