/** Adaptador de la Relatoría de ANCP - Colombia Compra Eficiente (normativa y conceptos de contratación estatal). */
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import { identidadDeTitulo } from '../../../nucleo/norma/identidad.ts'
import { listaJson } from '../../../nucleo/parse/json.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { regulador, type ActoSectorial, type OpcionesSectorial } from '../adaptador.ts'

const BASE = 'https://relatoria.colombiacompra.gov.co'
const API = `${BASE}/wp-json/wp/v2`
const LIMITE_API = 20

type WpItem = {
  readonly id?: number
  readonly date?: string
  readonly link?: string
  readonly title?: { readonly rendered?: string }
  readonly content?: { readonly rendered?: string }
}

function actoDe(item: WpItem, esConcepto: boolean): ActoSectorial {
  const titulo = colapsarEspacios(cargar(item.title?.rendered ?? '').text())
  const link = item.link?.trim() ?? ''
  if (!titulo || !link) {
    throw new CanarioError('la API de Relatoría ANCP-CCE devolvió un elemento sin título ni enlace')
  }
  const cuerpo = colapsarEspacios(cargar(item.content?.rendered ?? '').text())
  if (esConcepto) {
    const m = titulo.match(/^C-(\d+)\s+de\s+(\d{4})/i)
    return {
      tipo: 'Concepto',
      numero: m?.[1] ?? '',
      anio: m?.[2] ?? item.date?.slice(0, 4) ?? '',
      fecha: item.date?.slice(0, 10) ?? '',
      epigrafe: `${titulo}${cuerpo ? ` — ${cuerpo.slice(0, 260)}` : ''}`,
      url: link,
    }
  }
  const id = identidadDeTitulo(titulo)
  return {
    tipo: id?.tipo ?? (titulo.split(/\s+/)[0] || 'Norma'),
    numero: id?.numero ?? '',
    anio: id?.anio ?? item.date?.slice(0, 4) ?? '',
    fecha: item.date?.slice(0, 10) ?? '',
    epigrafe: `${titulo}${cuerpo ? ` — ${cuerpo.slice(0, 260)}` : ''}`,
    url: link,
  }
}

async function consultarEndpoint(
  endpoint: 'normativa' | 'conceptos',
  opts: OpcionesSectorial,
  perPage: number,
): Promise<{ items: ActoSectorial[]; total: number; url: string }> {
  const params = new URLSearchParams({
    per_page: String(Math.min(Math.max(perPage, 1), LIMITE_API)),
    _fields: 'id,date,link,title,content',
  })
  if (opts.texto?.trim()) params.set('search', opts.texto.trim())
  const url = `${API}/${endpoint}?${params}`
  const r = await pedir(url, 30_000)
  if (r.status !== 200) {
    throw new Error(`La Relatoría de ANCP-CCE (${endpoint}) respondió ${r.status}.`)
  }
  const totalHeader = r.cabeceras['x-wp-total']
  if (totalHeader === undefined || !/^\d+$/.test(String(totalHeader))) {
    throw new CanarioError(`la Relatoría de ANCP-CCE (${endpoint}) no devolvió la cabecera x-wp-total esperada`)
  }
  const datos = listaJson<WpItem>(r.cuerpo, `la API de Relatoría ANCP-CCE (${endpoint})`)
  return {
    items: datos.map((x) => actoDe(x, endpoint === 'conceptos')),
    total: Number(totalHeader),
    url,
  }
}

function endpointsPara(tipo: string | undefined): ReadonlyArray<'normativa' | 'conceptos'> {
  if (!tipo) return ['normativa', 'conceptos']
  const norm = sinTildes(tipo).trim().toLowerCase()
  if (norm.startsWith('concepto')) return ['conceptos']
  return ['normativa']
}

export default regulador({
  id: 'ancp',
  nombre: 'ANCP - Colombia Compra Eficiente',
  sector: 'contratación estatal y compras públicas (normativa y conceptos de relatoría)',
  portal: `${BASE}/normativa/`,
  acceso: 'publico',
  tiposDocumento: ['Ley', 'Decreto', 'Resolución', 'Circular', 'Concepto'],
  areas: ['Derecho de la Contratación Estatal'],
  cobertura:
    'Consulta la Relatoría pública de ANCP-CCE: normativa compilada de contratación estatal (~250 actos) y ' +
    'conceptos jurídicos de Colombia Compra Eficiente (~7.986 conceptos) con texto completo legible.',
  limitaciones:
    'No incluye datos transaccionales de SECOP I/II/TVEC, laudos ni providencias del Consejo de Estado en esta vía ' +
    '(las providencias del Consejo van en jurisprudencia). El filtro por anio recorta en local sobre la página devuelta ' +
    'porque WordPress indexa por fecha de publicación en el portal y no por año del acto; no publica estado de vigencia.',
  advertencia:
    'Cubre normativa compilada y conceptos de la Relatoría ANCP-CCE; no incluye datos operativos de SECOP ni afirma vigencia.',
  canario: 'institucion="ancp", palabras="secop"',
  async buscar(opts) {
    const endpoints = endpointsPara(opts.tipo)
    const porBloque = opts.limite ?? 10
    const resultados = []
    for (const ep of endpoints) {
      resultados.push(await consultarEndpoint(ep, opts, porBloque))
    }
    const items = resultados.flatMap((r) => r.items)
    const filtrados = opts.anio ? items.filter((a) => a.anio === opts.anio) : items
    const total = resultados.reduce((s, r) => s + r.total, 0)
    return {
      items: filtrados.slice(0, porBloque),
      total,
      url: resultados.map((r) => r.url).join(' , '),
    }
  },
})
