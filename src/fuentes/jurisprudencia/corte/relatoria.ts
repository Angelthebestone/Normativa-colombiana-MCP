import { pedir as http } from '../../../nucleo/http/index.ts'
import type { Providencia } from './providencia.ts'

export const BASE = 'https://www.corteconstitucional.gov.co/relatoria'
export const BUSCADOR = `${BASE}/buscador_new/`


export async function pedir(url: string, plazo = 60_000): Promise<string> {
  let res: Awaited<ReturnType<typeof http>>
  try {
    res = await http(url, plazo, 'application/json,text/html,*/*')
  } catch (e) {
    throw new Error(`No se pudo contactar la relatoría de la Corte Constitucional (${(e as Error).message}).`)
  }
  // El sitio redirige a minúsculas; seguimos una sola vez.
  if (res.status >= 300 && res.status < 400) throw new Error(`La relatoría redirigió (${res.status}) para ${url}.`)
  if (res.status !== 200) throw new Error(`La relatoría de la Corte respondió ${res.status}.`)
  return res.cuerpo
}

type FuenteES = {
  prov_id?: string | number
  prov_sentencia?: string
  prov_tipo?: string
  prov_f_sentencia?: string
  prov_f_public?: string
  prov_tema?: string
  prov_sintesis?: string
  prov_magistrados?: unknown
  prov_expediente?: string
  rutahtml?: string
}
type HitES = { _id?: string; _source?: FuenteES }
type BloqueHits = { total?: { value?: number }; hits?: HitES[] }
// `parametros.rangomin` es el eco de la página pedida; con pagina=2 vale 101 (medido el 2026-12-04).
type RespuestaES = { data?: { hits?: BloqueHits }; hits?: BloqueHits; parametros?: { rangomin?: number } }

// Se compara sin tildes porque esbuild escapa la «ú» en el bundle y el servidor la trae literal.
function extraerJson(bruto: string): { json: unknown; avisoFlexible: boolean } {
  const avisoFlexible = /no fue posible ejecutar b[úu]squedas flexibles/i.test(bruto)
  const inicio = bruto.search(/[{[]/)
  if (inicio === -1) return { json: null, avisoFlexible }
  const final = bruto.lastIndexOf(bruto[inicio] === '{' ? '}' : ']')
  if (final <= inicio) return { json: null, avisoFlexible }
  try {
    return { json: JSON.parse(bruto.slice(inicio, final + 1)), avisoFlexible }
  } catch {
    return { json: null, avisoFlexible }
  }
}

export async function pedirJson(url: string, plazo?: number): Promise<{ json: RespuestaES | HitES[] | null; avisoFlexible: boolean }> {
  const { json, avisoFlexible } = extraerJson(await pedir(url, plazo))
  return { json: json as RespuestaES | HitES[] | null, avisoFlexible }
}

export type Citacion = { sentencia: string; tipo: string; fecha: string; tema: string; ruta: string; url: string }

type RespuestaCitaciones = { citaciones?: { hits?: { total?: { value?: number }; hits?: HitES[] } } }

// El buscador completo falla para citas; la ficha responde con el bloque de citaciones (medido 2026-09-28).
export async function citantes(provId: string): Promise<{ total: number; items: Citacion[] }> {
  const url =
    `${BUSCADOR}?&prov_id=${encodeURIComponent(provId)}&buscar_por=&searchOption=&` +
    'accion=ver_modal_detalle_providencia&tipo=json'
  const { json } = extraerJson(await pedir(url, 40_000))
  const bloque = (json as RespuestaCitaciones | null)?.citaciones?.hits
  if (!bloque) {
    throw new Error(
      `La relatoría no devolvió la relación de citaciones de la providencia ${provId} (respuesta sin el bloque ` +
        `esperado). No se puede afirmar que nadie la cite.`,
    )
  }
  const items = (bloque.hits ?? []).map((h) => {
    const s = h._source ?? {}
    const ruta = texto(s.rutahtml)
    return {
      sentencia: texto(s.prov_sentencia),
      tipo: texto(s.prov_tipo),
      fecha: texto(s.prov_f_sentencia),
      tema: texto(s.prov_tema),
      ruta,
      url: ruta ? `${BASE}/${ruta}` : '',
    }
  })
  return { total: typeof bloque.total?.value === 'number' ? bloque.total.value : items.length, items }
}

export const texto = (v: unknown): string => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

export function aProvidencia(hit: HitES): Providencia {
  const s = hit._source ?? {}
  const ruta = texto(s.rutahtml)
  return {
    id: String(s.prov_id ?? hit._id ?? ''),
    sentencia: texto(s.prov_sentencia),
    tipo: texto(s.prov_tipo),
    fecha: texto(s.prov_f_sentencia),
    publicacion: texto(s.prov_f_public),
    tema: texto(s.prov_tema),
    sintesis: texto(s.prov_sintesis),
    magistrados: Array.isArray(s.prov_magistrados) ? s.prov_magistrados.map(texto) : [],
    expediente: texto(s.prov_expediente),
    ruta,
    url: ruta ? `${BASE}/${ruta}` : '',
  }
}
