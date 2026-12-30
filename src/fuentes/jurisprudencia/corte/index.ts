import { Memoria, TTL_BUSQUEDA_MS } from '../../../nucleo/cache/memoria.ts'
import { parsearCita, rutaDeSentencia } from '../../../nucleo/citas/index.ts'
import { type Opciones, pedir, type Respuesta } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar, textoDe } from '../../../nucleo/parse/limpieza.ts'
import { sinVacias } from '../../../nucleo/parse/stopwords.ts'
import { colapsarEspacios, limpiarTermino, paraComparar } from '../../../nucleo/parse/texto.ts'
import { mensajeDe } from '../../../nucleo/registro.ts'

const BASE = 'https://www.corteconstitucional.gov.co/relatoria'
const BUSCADOR = `${BASE}/buscador_new/`
const MAXIMO_NUCLEOS = 3

/** Cuántas providencias trae cada página de la relatoría. */
export const BLOQUE = 100

export const TIPOS = ['C', 'T', 'SU', 'A'] as const
export type TipoProvidencia = (typeof TIPOS)[number]

const SINONIMOS: Readonly<Record<string, TipoProvidencia>> = {
  constitucionalidad: 'C',
  tutela: 'T',
  tutelas: 'T',
  unificacion: 'SU',
  'sentencia de unificacion': 'SU',
  auto: 'A',
  autos: 'A',
}

export const tipoDe = (texto: string): TipoProvidencia | undefined => TIPOS.find((t) => t.toLowerCase() === paraComparar(texto)) ?? SINONIMOS[paraComparar(texto)]

export type Providencia = Readonly<Record<'id' | 'sentencia' | 'tipo' | 'fecha' | 'tema' | 'sintesis' | 'ruta' | 'url', string>> & { readonly magistrados: ReadonlyArray<string> }

type Hit = { readonly _id?: string; readonly _source?: Readonly<Record<string, unknown>> }
type Hits = { readonly total?: { readonly value?: number }; readonly hits?: ReadonlyArray<Hit> }

const plano = (v: unknown): string => (typeof v === 'string' ? colapsarEspacios(v.replace(/<\/?[a-z][^>]*>/gi, ' ')) : '')

function aProvidencia({ _id, _source: s = {} }: Hit): Providencia {
  const ruta = plano(s['rutahtml'])
  const magistrados = s['prov_magistrados']
  return {
    id: String(s['prov_id'] ?? _id ?? ''),
    sentencia: plano(s['prov_sentencia']),
    tipo: plano(s['prov_tipo']),
    fecha: plano(s['prov_f_sentencia']),
    tema: plano(s['prov_tema']),
    sintesis: plano(s['prov_sintesis']),
    magistrados: Array.isArray(magistrados) ? magistrados.map(plano) : [],
    ruta,
    url: ruta ? `${BASE}/${ruta}` : '',
  }
}

const deHits = ({ total, hits = [] }: Hits): { total: number; items: Providencia[] } => ({ total: total?.value ?? hits.length, items: hits.map(aProvidencia) })

async function traer(url: string, opciones: Pick<Opciones, 'plazo' | 'servicio'> = {}): Promise<string> {
  let r: Respuesta
  try {
    r = await pedir(url, { accept: 'application/json,text/html,*/*', ...opciones })
  } catch (e) {
    throw new Error(`No se pudo contactar la relatoría de la Corte Constitucional (${mensajeDe(e)}).`)
  }
  if (r.status !== 200) throw new Error(`La relatoría de la Corte respondió ${r.status} al pedir ${url}.`)
  return r.cuerpo
}

// El buscador depende de un Elasticsearch que cae solo (500 «No alive nodes», medido el 2026-12-29); las sentencias se siguen leyendo.
async function traerDelBuscador(consulta: string, plazo?: number): Promise<string> {
  try {
    return await traer(`${BUSCADOR}?${consulta}`, { servicio: 'buscador', ...(plazo ? { plazo } : {}) })
  } catch (e) {
    throw new Error(`${mensajeDe(e)} Falló su buscador; una sentencia concreta puede leerse con tipo, numero y anio.`)
  }
}

// El buscador mezcla avisos en HTML antes y después del JSON.
function jsonEmbebido<T>(bruto: string): T | null {
  try {
    return JSON.parse(bruto.slice(bruto.indexOf('{'), bruto.lastIndexOf('}') + 1)) as T
  } catch {
    return null
  }
}

type Consulta = { readonly total: number; readonly items: ReadonlyArray<Providencia>; readonly nucleos?: ReadonlyArray<string>; readonly sinBuscar?: ReadonlyArray<string>; readonly enTodos?: number }
type Ventana = { readonly desde?: string; readonly hasta?: string; readonly pagina: number; readonly maximo: number }

async function consultar(termino: string, v: Ventana): Promise<Consulta> {
  const p = new URLSearchParams({
    searchOption: 'texto',
    fini: v.desde ?? '1992-01-01',
    ffin: v.hasta ?? '2100-12-31',
    buscar_por: termino,
    maxprov: String(v.maximo),
    slop: '1',
    accion: 'search',
    tipo: 'json',
  })
  if (v.pagina > 1) p.set('pagina', String(v.pagina))
  const cuerpo = await traerDelBuscador(p.toString())
  if (/no fue posible ejecutar b[úu]squedas flexibles/i.test(cuerpo)) return combinarNucleos(termino, v)
  const json = jsonEmbebido<{ data?: { hits?: Hits }; parametros?: { rangomin?: number } }>(cuerpo)
  const hits = json?.data?.hits
  if (!hits) throw new CanarioError(json ? 'la respuesta de la relatoría no trae data.hits, el bloque de resultados' : 'la relatoría no devolvió JSON en la búsqueda de providencias')
  const esperado = (v.pagina - 1) * BLOQUE + 1
  const eco = json.parametros?.rangomin
  if (v.pagina > 1 && eco !== esperado) {
    throw new CanarioError(`la relatoría cambió su paginación: para la página ${v.pagina} esperaba rangomin=${esperado} y respondió ${eco === undefined ? 'sin rangomin' : `rangomin=${eco}`}`)
  }
  return deHits(hits)
}

// Providencias que traían cada palabra en la relatoría: la más rara es la que distingue la búsqueda.
const FRECUENCIA: Readonly<Record<string, number>> = {
  lanzamiento: 495, desalojo: 970, querella: 987, ficticia: 1395, renuencia: 1449, amparo: 30025, policivo: 1944, policiva: 1944, irregular: 5264, mora: 6554,
  inspeccion: 6637, policia: 7744, superado: 9721, entrega: 10861, diligencia: 13682, incumplimiento: 17211, plazo: 17553, razonable: 20177, omision: 23007,
  debido: 36954, autoridad: 40660, cumplimiento: 41045, hecho: 41577, accion: 44222, orden: 45443, proceso: 47149,
}

/** Cuando el portal rechaza la frase, busca sus palabras más raras por separado y pone delante lo que sale en todas. */
async function combinarNucleos(termino: string, v: Ventana): Promise<Consulta> {
  const frecuencia = (palabra: string): number => FRECUENCIA[paraComparar(palabra)] ?? 0
  const candidatas = [...new Set(sinVacias(termino.toLowerCase().split(' ').filter(Boolean)))].sort((a, b) => frecuencia(a) - frecuencia(b) || b.length - a.length)
  if (candidatas.length <= 1) return { total: 0, items: [] }
  const nucleos: string[] = []
  const halladas = new Map<string, { readonly p: Providencia; n: number }>()
  let total = 0
  for (const nucleo of candidatas.slice(0, MAXIMO_NUCLEOS)) {
    const r = await consultar(nucleo, { ...v, maximo: BLOQUE })
    if (!r.items.length) continue
    nucleos.push(nucleo)
    total = Math.max(total, r.total)
    for (const p of r.items) {
      const previa = halladas.get(p.ruta)
      if (previa) previa.n++
      else halladas.set(p.ruta, { p, n: 1 })
    }
  }
  if (!nucleos.length) return { total: 0, items: [] }
  const ordenadas = [...halladas.values()].sort((a, b) => b.n - a.n)
  return { total: Math.max(total, halladas.size), items: ordenadas.map((c) => c.p), nucleos, sinBuscar: candidatas.filter((x) => !nucleos.includes(x)), enTodos: ordenadas.filter((c) => c.n === nucleos.length).length }
}

export type Filtros = { readonly desde?: string; readonly hasta?: string; readonly limite: number; readonly tipos?: ReadonlyArray<TipoProvidencia>; readonly pagina?: number }
export type Hallado = Consulta & { readonly delTipo?: { readonly revisadas: number; readonly halladas: number } }

export async function buscar(termino: string, { limite, tipos, pagina = 1, ...ventana }: Filtros): Promise<Hallado> {
  const r = await consultar(limpiarTermino(termino), { ...ventana, pagina, maximo: pagina > 1 || tipos ? BLOQUE : limite })
  const prefijo = (p: Providencia): string => /^\s*(SU|C|T|A)\b/i.exec(p.sentencia)?.[1]?.toUpperCase() ?? ''
  const items = tipos ? r.items.filter((p) => tipos.some((t) => t === prefijo(p))) : r.items
  return { ...r, items: items.slice(0, limite), delTipo: tipos && { revisadas: r.items.length, halladas: items.length } }
}

/** Las providencias que la relatoría registra como citantes de otra. */
export async function citantes(id: string): Promise<{ total: number; items: Providencia[] }> {
  const cuerpo = await traerDelBuscador(`&prov_id=${encodeURIComponent(id)}&buscar_por=&searchOption=&accion=ver_modal_detalle_providencia&tipo=json`, 40_000)
  const hits = jsonEmbebido<{ citaciones?: { hits?: Hits } }>(cuerpo)?.citaciones?.hits
  if (hits) return deHits(hits)
  throw new Error(`La relatoría no devolvió la relación de citaciones de la providencia ${id} (respuesta sin el bloque esperado). No se puede afirmar que nadie la cite.`)
}

type Leida = { readonly url: string; readonly texto: string }

async function leerRuta(ruta: string): Promise<Leida | undefined> {
  const url = `${BASE}/${ruta}`
  const html = await traer(url)
  const esPortada = html.includes('data-beasties-container') || /<title>\s*CORTE CONSTITUCIONAL DE COLOMBIA/i.test(html)
  return esPortada ? undefined : { url, texto: textoDe(cargar(html).find('body')) }
}

/** El texto de una providencia por su ruta o su cita, o `undefined` si la relatoría no la tiene. */
export async function leer(rutaOCita: string): Promise<Leida | undefined> {
  const limpia = rutaOCita.replace(/^https?:\/\/[^/]+\/relatoria\//i, '').replace(/^\/+/, '')
  const ruta = /^[\w./-]+\.html?$/i.test(limpia) ? limpia : rutaDeSentencia(rutaOCita)
  if (!ruta) throw new Error(`Ruta de providencia inválida: ${rutaOCita}. Se espera "2024/T-099-24.htm" o la cita "T-099/24".`)
  const leida = await leerRuta(ruta)
  if (leida) return leida
  // El nombre del archivo no siempre sigue la regla: antes de negar una sentencia se pregunta su ruta al buscador.
  const sentencia = parsearCita(ruta.split('/').at(-1)!.replace(/\.html?$/i, ''))?.sentencia
  const v = sentencia ? await verificar(sentencia) : undefined
  if (v?.estado === 'no-medido') throw new Error(`La relatoría no tiene ${sentencia} en la ruta "${ruta}" y no se pudo buscar otra (${v.motivo}). No se puede afirmar que no exista.`)
  return v?.estado === 'existe' && v.providencia.ruta && v.providencia.ruta !== ruta ? leerRuta(v.providencia.ruta) : undefined
}

type Verificacion =
  | { readonly estado: 'existe'; readonly providencia: Providencia }
  | { readonly estado: 'no-existe'; readonly sondeos: ReadonlyArray<string> }
  | { readonly estado: 'no-medido'; readonly motivo: string }

const verificadas = new Memoria<Verificacion>({ entradas: 128 })

/** Si una sentencia está en la relatoría, probando las formas en que la escribe; un fallo de red no es un «no existe». */
export async function verificar(sentencia: string): Promise<Verificacion> {
  const identidad = (s: string): string => s.replace(/[\s.\-/]/g, '').toUpperCase()
  const guardada = verificadas.obtener(sentencia)
  if (guardada) return guardada
  const cita = parsearCita(sentencia)
  const anio = cita?.anio
  // El buscador escribe los autos «A. 004/09» y solo los encuentra por «004/09» (medido el 2026-12-26).
  const formas = [...(cita?.tipo === 'Auto' ? [sentencia.replace(/^A-/, '')] : []), sentencia, sentencia.replace(/-/g, ''), ...(cita?.sentencia && anio ? [`${cita.sentencia.split('/')[0]} de ${anio}`] : [])]
  const ventana = anio ? { desde: `${anio}-01-01`, hasta: `${Number(anio) + 1}-01-01` } : {}
  try {
    for (const forma of formas) {
      const { items } = await buscar(forma, { limite: 20, ...ventana })
      const providencia = items.find((p) => identidad(p.sentencia) === identidad(sentencia))
      if (providencia) return verificadas.poner(sentencia, { estado: 'existe', providencia }, TTL_BUSQUEDA_MS)
    }
    return verificadas.poner(sentencia, { estado: 'no-existe', sondeos: formas }, TTL_BUSQUEDA_MS)
  } catch (e) {
    return { estado: 'no-medido', motivo: mensajeDe(e) }
  }
}
