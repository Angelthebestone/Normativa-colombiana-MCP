import { HORA_MS, Memoria, TTL_BUSQUEDA_MS } from '../../nucleo/cache/memoria.ts'
import { pedir, pedirJson } from '../../nucleo/http/index.ts'
import { citaNorma } from '../../nucleo/norma/cita_oficial.ts'
import type { ConsultaNorma, Hallazgo } from '../../nucleo/norma/consulta.ts'
import { hallazgoDe, refDe, type Busqueda, type FuenteNorma, type Lectura } from '../../nucleo/norma/fuente.ts'
import { normalizarNumero, normalizarTipo, tipoCompatible } from '../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { jsonDe } from '../../nucleo/parse/json.ts'
import { cargar, textoDe } from '../../nucleo/parse/limpieza.ts'
import { avisoSinTexto, CARACTERES_MINIMOS_DE_TEXTO } from '../../nucleo/parse/pdf.ts'
import { colapsarEspacios, limpiarTermino, paraComparar } from '../../nucleo/parse/texto.ts'
import { mensajeDe } from '../../nucleo/registro.ts'

const LEXIS = 'https://lexis.minjusticia.gov.co'
const INDICE = `${LEXIS}/elasticsearch/documents_pdn/_search`
const COLECCION_DE_NORMAS = 30
const PLAZO_MS = 8_000
// Un documento tarda más que una búsqueda en salir, pero sin plazo propio una caída costaba 42 s (medido el 2026-12-21).
const PLAZO_DOCUMENTO_MS = 15_000
const CAMPOS_TEXTO =
  'name^5 epigrafe^2 anio^2 materia^2 tipo tipodocumento numero sector subtipo estado entidad accionante demandante magistradoponente consejeroponente magistradosuprema normademandada documentofuente numerodiariooficial numeroradicacionproceso'

type Registro = Partial<Record<'id' | 'visualizacion' | 'name' | 'titulo' | 'tipo' | 'subtipo' | 'numero' | 'anio' | 'epigrafe' | 'estado' | 'entidad', string | number | null>>

export type Ficha = Readonly<Record<'id' | 'titulo' | 'tipo' | 'subtipo' | 'numero' | 'anio' | 'epigrafe' | 'estado' | 'entidad' | 'url', string>>

const enlace = (id: string): string => `${LEXIS}/minjusticia/viewDocument/${id}`
const plano = (v: unknown): string => colapsarEspacios(String(v ?? ''))
const sinCeros = (n: string): string => (/^\d+$/.test(n) ? String(Number(n)) : n)

function fichaDe(d: Registro): Ficha | null {
  const id = plano(d.visualizacion ?? d.id)
  if (!id) return null
  return {
    id,
    titulo: colapsarEspacios(plano(d.titulo ?? d.name).replace(/\s+\d{9,}\s*$/, '').replace(/\bnull\b/g, '')),
    tipo: plano(d.tipo).toUpperCase(),
    subtipo: plano(d.subtipo).toUpperCase(),
    numero: plano(d.numero),
    anio: plano(d.anio),
    epigrafe: plano(d.epigrafe),
    estado: plano(d.estado),
    entidad: plano(d.entidad),
    url: enlace(id),
  }
}

async function consultar(size: number, filtro: ReadonlyArray<object>, must?: ReadonlyArray<object>): Promise<Ficha[]> {
  const filter = [{ term: { configid: COLECCION_DE_NORMAS } }, ...filtro]
  const json = await pedirJson<{ hits?: { hits?: { _source?: Registro }[] } }>(INDICE, { ...(must ? { from: 0, size, track_total_hits: true } : { size }), query: { bool: { filter, must } } }, PLAZO_MS)
  const hits = json.hits?.hits
  if (!Array.isArray(hits)) throw new CanarioError('el índice de SUIN no trae hits.hits')
  return hits.map((h) => fichaDe(h._source ?? {})).filter((f) => f !== null)
}

async function fichasPorNumero(numero: string, anio?: string): Promise<Ficha[]> {
  const filtro = [{ term: { 'numero.keyword': sinCeros(numero) } }, ...(anio ? [{ term: { 'anio.keyword': anio } }] : [])]
  return (await consultar(anio ? 20 : 50, filtro)).filter((f) => f.tipo && f.numero && f.anio)
}

export type EstadoFicha =
  | { readonly ok: true; readonly ficha: Ficha }
  | { readonly ok: false; readonly razon: 'no-consta' }
  | { readonly ok: false; readonly razon: 'ficha-caida'; readonly detalle: string }

const estados = new Memoria<EstadoFicha>({ entradas: 256 })

/** La ficha de vigencia de una norma nacional; una caída del portal no se guarda ni se confunde con «no consta». */
export async function ficha(tipo: string, numero: string, anio: string): Promise<EstadoFicha> {
  const pedido = paraComparar(tipo).toUpperCase()
  const clave = `${pedido} ${sinCeros(numero)} ${anio}`
  const guardado = estados.obtener(clave)
  if (guardado) return guardado
  try {
    const esLaPedida = (f: Ficha): boolean => pedido === f.tipo || pedido === paraComparar(f.subtipo).toUpperCase() || pedido.startsWith(`${f.tipo} `)
    const f = (await fichasPorNumero(numero, anio)).find(esLaPedida)
    return f ? estados.poner(clave, { ok: true, ficha: f }, HORA_MS / 2) : estados.poner(clave, { ok: false, razon: 'no-consta' }, TTL_BUSQUEDA_MS)
  } catch (e) {
    return { ok: false, razon: 'ficha-caida', detalle: mensajeDe(e) }
  }
}

export type Afectacion = { readonly articulo: string; readonly accion: string; readonly por: string }

type Documento = {
  readonly titulo: string
  readonly epigrafe: string
  readonly estado: string
  readonly entidad: string
  readonly url: string
  readonly texto: string
  readonly modificaciones: ReadonlyArray<Afectacion>
  readonly jurisprudencia: ReadonlyArray<Afectacion>
  readonly notasVigencia: ReadonlyArray<string>
  readonly fechas: Readonly<Record<string, string>>
}

type RespuestaDocumento = { data?: { textoHtml?: string; vigencia?: string; epigrafe?: string; entidadEmisora?: string } | null }

function documentoDe(json: RespuestaDocumento, id: string): Documento {
  const d = json.data
  if (typeof d?.textoHtml !== 'string') throw new CanarioError('el documento de SUIN no trae data.textoHtml')
  const pagina = cargar(d.textoHtml)
  const afectaciones = (seccion: string): Afectacion[] =>
    pagina.find(`[id$=${seccion}] li.resumenvigencias`).mapa((li) => {
      const articulo = plano(li.children('b').first().text()).replace(/:$/, '')
      return li.find('li.referencia').mapa((ref) => {
        const por = plano(ref.find('a').last().text())
        return { articulo, accion: plano(plano(ref.text()).replace(por, '')), por }
      })
    }).flat()
  const parrafos = pagina.find('table#toc p').mapa((p) => plano(p.text()))
  const fechas = parrafos.flatMap((p, i) => (/^Fecha de /i.test(p) && /^\d{2}\/\d{2}\/\d{4}$/.test(parrafos[i + 1] ?? '') ? [[p, parrafos[i + 1]!]] : []))
  const titulo = plano(pagina.find('#titulotipo').text())
  const datos = {
    titulo,
    url: enlace(id),
    epigrafe: plano(d.epigrafe).replace(/^null$/, ''),
    estado: plano(d.vigencia).replace(/^null$/, ''),
    entidad: plano(d.entidadEmisora).replace(/^null$/, ''),
    modificaciones: afectaciones('ResumenNotasVigencia'),
    jurisprudencia: afectaciones('ResumenAfectacionesJurisp'),
    notasVigencia: pagina.find('#tablita > ul.resumenvigencias > li.referencia').mapa((li) => plano(li.text())).filter(Boolean),
    fechas: Object.fromEntries(fechas) as Record<string, string>,
  }
  const cuerpo = pagina.find('body')
  const articulado = titulo ? cuerpo.children('div').last() : cuerpo
  if (!titulo) pagina.find('header, #toolPanel, #toolFab, .slider, table#toc, [style*="display: none"]').reemplazar()
  return { ...datos, texto: textoDe(articulado).replace(/(\b(?:ART[IÍ]CULO|Art[ií]culo)\s+\d+[A-Za-z]?\s*[°ºo]?\.)(?=[^\s\d])/g, '$1 ') }
}

export async function documento(id: string): Promise<Documento | null> {
  const r = await pedir(`${LEXIS}/suin-search/api/documentos/${id}`, { plazo: PLAZO_DOCUMENTO_MS, accept: 'application/json' }).catch((e: unknown) => {
    throw new Error(`SUIN-Juriscol no respondió al pedir el documento ${id} (${mensajeDe(e)}). No es que la norma no exista: vuelve a intentarlo o búscala con norma por tipo, número y año.`)
  })
  if (r.status === 204 || (r.status === 200 && !r.cuerpo.trim())) return null
  if (r.status !== 200) throw new Error(`SUIN-Juriscol respondió ${r.status} al pedir el documento ${id}.`)
  return documentoDe(jsonDe<RespuestaDocumento>(r.cuerpo, 'el documento de SUIN'), id)
}

const estadoCopiado = (f: Ficha): string | undefined => (f.estado ? `${f.estado} (ficha SUIN, copiado tal cual)` : undefined)

function porNumero(f: Ficha, c: ConsultaNorma): Hallazgo {
  const casaSubtipo = c.tipo && f.subtipo && tipoCompatible(c.tipo, f.subtipo)
  return {
    ref: { fuente: 'suin', id: f.id },
    titulo: `${f.tipo.charAt(0)}${f.tipo.slice(1).toLowerCase()} ${f.numero} de ${f.anio}${f.entidad ? ` — ${f.entidad}` : ''}`,
    resumen: f.epigrafe,
    url: f.url,
    emisor: f.entidad,
    identidad: { tipo: normalizarTipo(casaSubtipo ? f.subtipo : f.tipo), numero: normalizarNumero(f.numero), anio: f.anio },
    estado: estadoCopiado(f),
  }
}

async function buscar(c: ConsultaNorma, limite: number): Promise<Busqueda> {
  if (c.numero && !c.palabras) return { hallazgos: (await fichasPorNumero(c.numero, c.anio)).map((f) => porNumero(f, c)) }
  const query = limpiarTermino([c.tipo, c.numero, c.anio, c.palabras].filter(Boolean).join(' '))
  const texto = { multi_match: { query, fields: CAMPOS_TEXTO.split(' '), type: 'cross_fields', minimum_should_match: '2<75%' } }
  const fichas = await consultar(Math.min(limite, 50), [], query ? [texto] : [])
  return {
    hallazgos: fichas.map((f) => hallazgoDe({ fuente: 'suin', id: f.id }, { titulo: f.titulo, resumen: f.epigrafe, url: f.url, emisor: f.entidad, estado: estadoCopiado(f) })),
  }
}

async function leer(id: string): Promise<Lectura> {
  const d = await documento(id)
  if (!d) throw new Error(`SUIN-Juriscol no tiene un documento con id ${id}. Vuelve a buscarlo con norma.`)
  const ficha = [
    d.epigrafe,
    d.entidad && `Entidad: ${d.entidad}`,
    d.estado && `Estado de vigencia (ficha SUIN, copiado tal cual): ${d.estado}`,
    ...Object.entries(d.fechas).map(([k, v]) => `${k}: ${v}`),
    ...d.notasVigencia.slice(0, 10).map((n) => `Nota de vigencia: ${n}`),
  ].filter(Boolean)
  const base = {
    titulo: d.titulo || `Documento ${id} de SUIN-Juriscol`,
    url: d.url,
    ficha,
    notas: [...d.modificaciones, ...d.jurisprudencia].map((a) => ({ articulo: a.articulo, nota: a.accion })),
    cita: citaNorma(d),
  }
  if (d.texto.length >= CARACTERES_MINIMOS_DE_TEXTO) return { ...base, texto: d.texto }
  return { ...base, texto: '', sinTexto: avisoSinTexto(d.texto.length, d.url) }
}

export const SUIN: FuenteNorma = { clave: 'suin', nombre: 'SUIN-Juriscol', buscar, leer: (ref) => leer(refDe(ref, 'suin').id) }
