import { radicadoOMuere } from '../../../nucleo/citas/index.ts'
import type { Nodo } from '../../../nucleo/html/index.ts'
import { leerHtml } from '../../../nucleo/html/index.ts'
import { sesionWebForms } from '../../../nucleo/http/formularios.ts'
import { pedir, pedirBytes } from '../../../nucleo/http/index.ts'
import { entradasZip, esZip, leerEntradaZip } from '../../../nucleo/documento/xlsx.ts'
import { CanarioError, exigir } from '../../../nucleo/parse/errores.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { terminosSignificativos } from '../../../nucleo/parse/stopwords.ts'
import { colapsarEspacios, decodificarEntidades, limpiarTermino, paraComparar } from '../../../nucleo/parse/texto.ts'
import { DocumentoPdf } from '../../../nucleo/pdf/documento.ts'
import type { PaginasSinTexto } from '../../../nucleo/pdf/ilegibles.ts'
import { sinMembretesDePagina } from '../../../nucleo/pdf/membretes.ts'
import { textoDePagina } from '../../../nucleo/pdf/texto/index.ts'

const BASE = 'https://samai.consejodeestado.gov.co'
const RESULTADOS = `${BASE}/TitulacionRelatoria/ResultadoBuscadorProvidenciasTituladas.aspx`
const CORPORACION = '1100103'
// La lista y el buscador por radicado pintan el mismo repetidor bajo prefijos distintos.
const RAIZ = 'ResultadoBusqueda1_TitulacionesRepeater_'
const POR_PAGINA = 10
const TITULACIONES_POR_PROVIDENCIA = 4

export const BUSCADOR = `${BASE}/TitulacionRelatoria/BuscadorProvidenciasTituladas.aspx`
const BOTON_RADICADO = 'ctl00$MainContent$BuscarRadicadoButton'
const CAMPO_RADICADO = 'ctl00$MainContent$NumeroRadicacionTextBox'
const SIN_RESULTADOS = 'No se encontraron resultados'

export type Titulacion = { readonly problema: string; readonly respuesta: string; readonly nota: string }

/** Radicado y huella del documento: identifica una providencia sin caducar, a diferencia del token. */
export type IdProvidencia = string & { readonly __marca: 'IdProvidencia' }

export type Providencia = Readonly<Record<'radicado' | 'fecha' | 'ponente' | 'sala' | 'clase' | 'actor' | 'demandado' | 'url' | 'token', string>> & {
  readonly titulaciones: ReadonlyArray<Titulacion>
  readonly id: IdProvidencia | null
}

const esId = (texto: string): texto is IdProvidencia => /^\d{23}:[0-9A-F]{64}$/.test(texto)

function idDeToken(token: string): IdProvidencia {
  const { NumProceso, guid } = jsonDe<Record<string, unknown>>(Buffer.from(token.split(',')[1] ?? '', 'base64url').toString('utf8'), 'la carga del token de SAMAI')
  const id = `${NumProceso}:${guid}`
  if (!esId(id)) throw new CanarioError(`el token de SAMAI ya no trae NumProceso (23 dígitos) y guid (64 hex): ${id}`)
  return id
}

export function idDeTexto(texto: string): IdProvidencia {
  const id = texto.trim()
  exigir(esId(id), `id "${texto}" no tiene la forma <23 dígitos del radicado>:<64 hexadecimales>. Cópialo tal como lo da jurisprudencia con corte="consejo_estado".`)
  return id
}

function enlaceBusqueda(texto: string, pagina: number, exacto: boolean): string {
  const consulta = colapsarEspacios(texto.replace(/[()]/g, ' '))
  const busqueda = exacto ? `("${consulta}")` : `(${consulta})`
  const dic = JSON.stringify({ corporacion: CORPORACION, modo: '2', filtro: '', busqueda, searchMode: 'any', PaginaActual: String(pagina - 1) })
  return `${RESULTADOS}?BusquedaDictionary=${encodeURIComponent(dic)}`
}

function titulacionesDe(porId: ReadonlyMap<string, Nodo>, n: number): Titulacion[] {
  const unicas = new Map<string, Titulacion>()
  for (const [id, nodo] of porId) {
    const m = /^(TitulacionProvidenciaTexto1_(\d+)_.*?)(?<!SeResuelve)ProblemaJuridicoLabel_(\d+)$/.exec(id)
    if (!m || Number(m[2]) !== n) continue
    const campo = (nombre: string, rotulo: RegExp): string => colapsarEspacios(porId.get(`${m[1]}${nombre}_${m[3]}`)?.text() ?? '').replace(rotulo, '')
    const problema = colapsarEspacios(nodo.text()).replace(/^Problema jur[íi]dico:\s*/i, '')
    const nota = campo('NotaRelatoriaLabel', /^NOTA DE RELATOR[ÍI]A:\s*/i)
    const clave = `${problema}\0${nota}`
    if (problema && !unicas.has(clave)) unicas.set(clave, { problema, respuesta: campo('SeResuelveProblemaJuridicoLabel', /^Respuesta al problema jur[íi]dico:\s*/i), nota })
  }
  return [...unicas.values()].slice(0, TITULACIONES_POR_PROVIDENCIA)
}

type Listado = { readonly paginas: number; readonly items: ReadonlyArray<Providencia> }

/** Las filas del repetidor de resultados y cómo se lee cada una. */
function tablaDe(raiz: Nodo, url: string): { readonly filas: number[]; readonly leidas: (cuales: ReadonlyArray<number>) => Providencia[] } {
  // Un índice por id: el repetidor nombra cada campo con su número de fila.
  const porId = new Map<string, Nodo>()
  raiz.find(`[id*="${RAIZ}"]`).cada((e) => {
    const id = e.attr('id')!.split(RAIZ)[1]!
    if (!porId.has(id)) porId.set(id, e)
  })
  const filas = [...porId.keys()].flatMap((id) => /^HypRadicado_(\d+)$/.exec(id)?.[1] ?? []).map(Number).sort((a, b) => a - b)
  const leidas = (cuales: ReadonlyArray<number>): Providencia[] => cuales.flatMap((n): Providencia[] => {
    const campo = (nombre: string): string => colapsarEspacios(porId.get(`${nombre}_${n}`)?.text() ?? '')
    const radicado = campo('HypRadicado')
    if (!radicado) return []
    const token = /tokenDocumento=([A-Za-z0-9_,.-]+)/.exec(porId.get(`documentlink_${n}`)?.attr('onclick') ?? '')?.[1] ?? ''
    const href = porId.get(`HypRadicado_${n}`)?.attr('href')
    return [{
      radicado,
      token,
      id: token ? idDeToken(token) : null,
      fecha: campo('LblFECHAPROC'),
      ponente: campo('LblPonente'),
      sala: campo('LbNombreSalaDecision'),
      clase: campo('LblClaseProceso'),
      actor: campo('LblActor'),
      demandado: campo('LblDemandado'),
      titulaciones: titulacionesDe(porId, n),
      url: href ? new URL(href, RESULTADOS).toString() : url,
    }]
  })
  return { filas, leidas }
}

async function consultar(texto: string, { desde = 0, limite, pagina, exacto }: { desde?: number; limite: number; pagina: number; exacto: boolean }): Promise<Listado> {
  const url = enlaceBusqueda(texto, pagina, exacto)
  const { status, cuerpo } = await pedir(url, { plazo: 120_000 })
  if (status !== 200) throw new Error(`SAMAI respondió ${status}.`)
  const raiz = leerHtml(cuerpo)
  const { filas, leidas } = tablaDe(raiz, url)
  const pedidas = filas.slice(desde, desde + limite)
  const items = leidas(pedidas)
  const rotulo = /de\s+([\d.,]+)/i.exec(colapsarEspacios(raiz.find('[id$="PaginaActualLabel"]').first().text()))?.[1]
  if (!filas.length && !cuerpo.includes('ResultadoBusqueda1')) {
    throw new CanarioError('SAMAI respondió sin el armazón de resultados: el enlace permanente de búsqueda dejó de devolver resultados')
  }
  // Si todo cabe en una página SAMAI no pinta la paginación: vale el total que sí declara (medido el 2026-12-29).
  const total = Number(colapsarEspacios(raiz.find('[id$="LblCantidadTotal"]').first().text()).replace(/[.,]/g, '') || Number.NaN)
  const paginas = rotulo ? Number(rotulo.replace(/[.,]/g, '')) : total <= POR_PAGINA ? Math.ceil(total / POR_PAGINA) : 0
  if (!items.length && (pedidas.length || (!filas.length && pagina <= paginas))) {
    throw new CanarioError(`SAMAI dice tener ${paginas} página(s) de resultados pero no se pudo leer ninguna providencia (los identificadores del repetidor cambiaron)`)
  }
  return { paginas, items }
}

/** Una página de `limite` resultados: SAMAI los da de 10 en 10 y un tramo puede caer entre dos de las suyas. */
async function tramo(texto: string, { limite, pagina, exacto }: { readonly limite: number; readonly pagina: number; readonly exacto: boolean }): Promise<Listado> {
  const antes = (pagina - 1) * limite
  const [primera, desde] = [Math.floor(antes / POR_PAGINA) + 1, antes % POR_PAGINA]
  const r = await consultar(texto, { desde, limite, pagina: primera, exacto })
  const faltan = desde + limite - POR_PAGINA
  const resto = faltan > 0 && primera < r.paginas ? (await consultar(texto, { limite: faltan, pagina: primera + 1, exacto })).items : []
  return { paginas: Math.ceil((r.paginas * POR_PAGINA) / limite), items: [...r.items, ...resto] }
}

export type Resultado = Listado & { readonly ampliada: boolean; readonly nota?: string }

export async function buscar(texto: string, o: { readonly limite: number; readonly pagina: number; readonly exacto: boolean }): Promise<Resultado> {
  const q = limpiarTermino(texto)
  const r = await tramo(q, o)
  if (r.items.length && !r.paginas) throw new CanarioError('SAMAI respondió sin el rótulo de paginación: no se sabe cuántas páginas de resultados hay')
  if (!o.exacto) {
    return { ...r, ampliada: false, nota: 'Modo ampliado (OR): el número de páginas NO mide pertinencia, solo cuántas providencias contienen alguna de las palabras. Repite con exacto=true para contar la frase.' }
  }
  if (!r.items.length && q.includes(' ')) {
    const amplia = await tramo(q, { ...o, exacto: false })
    const nota = `AVISO: la frase exacta "${q}" no apareció en ninguna providencia de esta página. Lo que sigue es una búsqueda AMPLIADA, con las palabras unidas por OR, así que puede incluir providencias que solo comparten alguna palabra suelta y el número de páginas NO mide pertinencia. Verifica la pertinencia de cada una antes de citarla.`
    if (amplia.items.length) return { ...amplia, ampliada: true, nota }
  }
  const exigidos = terminosSignificativos(q)
  if (exigidos.length < 2) return { ...r, ampliada: false }
  const heno = (p: Providencia): string => paraComparar(p.titulaciones.map((t) => `${t.problema} ${t.respuesta} ${t.nota}`).join(' '))
  return {
    paginas: r.paginas,
    items: r.items.filter((p) => exigidos.every((t) => heno(p).includes(t))),
    ampliada: false,
    nota: `Se exigieron TODOS los términos (${exigidos.join(', ')}) sobre el problema jurídico, la respuesta y la nota de relatoría: esto es un filtro local de pertinencia.`,
  }
}

function textoDelPdf(bytes: Uint8Array): { readonly texto: string; readonly ilegibles: PaginasSinTexto } {
  const doc = new DocumentoPdf(bytes)
  const paginas = doc.paginas.map((p) => ({ num: p.num, ...textoDePagina(doc, p) }))
  const crudas = paginas.map((p) => p.texto.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n'))
  return {
    texto: sinMembretesDePagina(crudas).replace(/\n{3,}/g, '\n\n').trim(),
    ilegibles: { paginas: paginas.filter((p) => p.ilegible).map((p) => p.num), total: paginas.length },
  }
}

/** El mismo XML de Word que lee `textoDeWord`; la URL del blob no pasa el origen de SAMAI. */
async function textoDelDocx(datos: Buffer): Promise<string> {
  if (!esZip(datos)) return ''
  try {
    const entrada = entradasZip(datos).get('word/document.xml')
    if (!entrada) return ''
    const xml = new TextDecoder().decode(await leerEntradaZip(datos, entrada))
    return decodificarEntidades(xml.replace(/<w:instrText\b[\s\S]*?<\/w:instrText>|<w:tab\b[^>]*\/>/gi, ' ').replace(/<w:br\b[^>]*\/>|<\/w:p>/gi, '\n').replace(/<[^<>]+>/g, '')).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
  } catch {
    return ''
  }
}

/** SAMAI titula por problema jurídico y repite la fila: un id sale una vez con sus problemas juntos. O(n). */
function sinRepetir(items: ReadonlyArray<Providencia>): Providencia[] {
  const porId = new Map<string, Providencia>()
  for (const p of items) {
    const clave = p.id ?? p.token
    const previa = porId.get(clave)
    const titulaciones = new Map([...(previa?.titulaciones ?? []), ...p.titulaciones].map((t) => [`${t.problema}\0${t.nota}`, t]))
    porId.set(clave, { ...(previa ?? p), titulaciones: [...titulaciones.values()].slice(0, TITULACIONES_POR_PROVIDENCIA) })
  }
  return [...porId.values()]
}

/** Todas las providencias tituladas de un proceso, por el buscador por radicado: el de texto no devuelve algunas (medido el 2026-12-29). */
export async function porRadicado(formateado: string): Promise<ReadonlyArray<Providencia>> {
  const digitos = (s: string): string => s.replace(/\D/g, '')
  const sesion = sesionWebForms({ nombre: 'SAMAI', dominios: [BASE] }, BUSCADOR)
  const { html } = await sesion.enviar(await sesion.abrir(), BOTON_RADICADO, { [CAMPO_RADICADO]: digitos(formateado) })
  const { filas, leidas } = tablaDe(leerHtml(html), BUSCADOR)
  if (!filas.length && !html.includes(SIN_RESULTADOS)) throw new CanarioError('el buscador por radicado de SAMAI no trajo resultados ni el aviso de que no los hay')
  return sinRepetir(leidas(filas).filter((p) => digitos(p.radicado) === digitos(formateado)))
}

export type Documento = { readonly texto: string; readonly fichero: string; readonly url: string; readonly ilegibles: PaginasSinTexto }

async function documentoDe(token: string): Promise<Documento | null> {
  const r = await pedir(`${BASE}/PaginasTransversales/VerProvidencia.aspx?tokenDocumento=${token}`, { plazo: 90_000 })
  const visor = r.status === 200 && /VerProvidenciaViewer\.init\([^,]+,\s*(\{[\s\S]*?\})\s*\)/.exec(r.cuerpo)?.[1]
  if (!visor) return null
  const { url, filename: fichero = '', forceZip } = jsonDe<{ url?: string; filename?: string; forceZip?: boolean }>(visor.replace(/\\u0026/g, '&'), 'la configuración del visor de SAMAI')
  if (!url) return null
  if (forceZip) return { texto: '', fichero, url, ilegibles: { paginas: [], total: 0 } }
  if (/\.docx($|\?)/i.test(url) || /\.docx$/i.test(fichero)) {
    const word = await pedirBytes(url, { accept: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document,*/*' })
    if (word.status !== 200) return null
    return { texto: await textoDelDocx(word.datos), fichero, url, ilegibles: { paginas: [], total: 0 } }
  }
  if (!/\.pdf($|\?)/i.test(url)) return { texto: '', fichero, url, ilegibles: { paginas: [], total: 0 } }
  const pdf = await pedirBytes(url)
  if (pdf.status !== 200) return null
  const leido = textoDelPdf(pdf.datos)
  return { texto: leido.texto, fichero, url, ilegibles: leido.ilegibles }
}

/** Una providencia y su documento por su id; `null` si SAMAI ya no la lista. */
export async function leer(id: IdProvidencia): Promise<{ readonly prov: Providencia; readonly doc: Documento | null } | null> {
  const prov = (await porRadicado(radicadoOMuere(id.slice(0, id.indexOf(':'))).formateado)).find((p) => p.id === id)
  return prov ? { prov, doc: await documentoDe(prov.token) } : null
}
