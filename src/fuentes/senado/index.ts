import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../nucleo/parse/texto.ts'
import { pedir } from '../../nucleo/http/index.ts'

// HTTP plano (medido 2026-09-28): el puerto 443 no abre; el llamador debe declarar que no hay cifrado.
export const BASE_SENADO = 'http://www.secretariasenado.gov.co/senado/basedoc'

type ResultadoArticulo =
  | { ok: true; archivo: string; numero: string; texto: string; url: string; actualizacion: string; tachados: boolean }
  | { ok: false; razon: 'no-existe' | 'no-respondio' | 'formato'; detalle: string }

const ANCLA = String.raw`<a\b[^>]*\sname\s*=\s*["']?([\w-]+)["']?[^>]*>`
const ANCLA_ARTICULO = String.raw`<a\b[^>]*\sname\s*=\s*["']?\d+["']?[^>]*>`
const OPCION = String.raw`<option\b([^>]*)>([\s\S]*?)(?=<\/option>|<option\b|<\/select>)`
const esArticulo = (nombre: string): boolean => /^\d+$/.test(nombre)

function parsearIndice(html: string, archivo: string): Map<string, string> {
  const sel = /<select[^>]*>[\s\S]*?<\/select>/i.exec(html)?.[0]
  if (!sel) throw new CanarioError(`el índice del Senado de "${archivo}" ya no trae el <select> de artículos`)
  const mapa = new Map<string, string>()
  for (const m of sel.matchAll(new RegExp(OPCION, 'gi'))) {
    const valor = /value\s*=\s*"([^"]*)"/i.exec(m[1] ?? '')?.[1] ?? ''
    const texto = (m[2] ?? '').replace(/<[^<>]*>/g, '').replace(/&nbsp;/gi, ' ').trim()
    if (!/^\d+$/.test(texto)) continue // las opciones «TITULO XVII» separan secciones, no son artículos
    const parte = /_pr(\d+)/.exec(valor)?.[1]
    mapa.set(texto, parte ? `${archivo}_pr${parte}.html` : `${archivo}.html`)
  }
  if (!mapa.size) throw new CanarioError(`el <select> del índice de "${archivo}" no trae ninguna opción de artículo`)
  return mapa
}

// El <select> omite 14 artículos (medido 2026-09-28); las partes son contiguas y el vecino menor acierta en los 11 publicados.
function parteDe(mapa: Map<string, string>, numero: string): string | undefined {
  const directo = mapa.get(numero)
  if (directo !== undefined) return directo
  const n = Number(numero)
  if (!Number.isInteger(n)) return undefined
  let menor: number | undefined
  let mayor: number | undefined
  for (const clave of mapa.keys()) {
    const k = Number(clave)
    if (k < n && (menor === undefined || k > menor)) menor = k
    if (k > n && (mayor === undefined || k < mayor)) mayor = k
  }
  const vecino = menor ?? mayor
  return vecino === undefined ? undefined : mapa.get(String(vecino))
}

// Frontera hasta el siguiente ancla (artículo o encabezado como Nivel091) para no colar el capítulo siguiente.
function extraerArticulo(html: string, numero: string): { texto: string; tachados: boolean } | null {
  const cortes: { numero: string | null; index: number }[] = []
  for (const m of html.matchAll(new RegExp(ANCLA, 'gi'))) {
    const nombre = m[1] ?? ''
    cortes.push({ numero: esArticulo(nombre) ? nombre : null, index: m.index! })
  }
  cortes.sort((a, b) => a.index - b.index)
  const i = cortes.findIndex((c) => c.numero === numero)
  if (i < 0) return null
  const inicio = cortes[i]!.index
  let fin = i + 1 < cortes.length ? cortes[i + 1]!.index : html.length
  const finDocumento = html.indexOf('<!--Fin documento-->')
  if (finDocumento > inicio) fin = Math.min(fin, finDocumento)
  return limpiar(html.slice(inicio, fin))
}

function limpiar(fragmento: string): { texto: string; tachados: boolean } {
  const $ = cargar(fragmento)
  $('a[title="Ir al inicio"]').remove()
  // Cajas vacías rellenadas por JS y de copia prohibida: se descartan.
  $('.caja_vja_encabezado, table.caja_vja_v').remove()
  $('a.antsig').each((_, el) => {
    const $p = $(el).closest('p')
    if ($p.length) $p.remove()
    else $(el).remove()
  })
  $('s').each((_, el) => {
    const $el = $(el)
    $el.replaceWith(`~~${$el.text()}~~`)
  })
  $('br').replaceWith('\n')
  $('p,div,li,tr,table,blockquote,h1,h2,h3,h4,h5,h6').each((_, el) => {
    $(el).append('\n\n')
  })
  const texto = $.root()
    .text()
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { texto, tachados: /~~/.test(texto) }
}

function fechaDeActualizacion(html: string): string {
  const txt = colapsarEspacios(cargar(html)('#update_date').text())
  return /Última actualizaci[óo]n:\s*(.*?)\s*(?:Derechos de autor|$)/i.exec(txt)?.[1]?.trim() ?? ''
}

async function pedirHtml(url: string): Promise<{ status: number; cuerpo: string } | { fallo: string }> {
  try {
    const r = await pedir(url, 40_000)
    return { status: r.status, cuerpo: r.cuerpo }
  } catch (e) {
    return { fallo: (e as Error).message }
  }
}

export async function articulo(archivo: string, numero: string): Promise<ResultadoArticulo> {
  const num = String(numero).trim()
  const urlIndice = `${BASE_SENADO}/${archivo}.html`

  const idx = await pedirHtml(urlIndice)
  if ('fallo' in idx) return { ok: false, razon: 'no-respondio', detalle: `${urlIndice}: ${idx.fallo}` }
  if (idx.status !== 200) {
    return { ok: false, razon: 'no-respondio', detalle: `el índice respondió ${idx.status} en ${urlIndice}` }
  }

  const mapa = parsearIndice(idx.cuerpo, archivo)
  const parte = parteDe(mapa, num)
  if (parte === undefined) {
    return { ok: false, razon: 'no-existe', detalle: `el índice de "${archivo}" no lista el artículo ${num}` }
  }

  const urlParte = `${BASE_SENADO}/${parte}`
  let htmlParte = idx.cuerpo
  if (parte !== `${archivo}.html`) {
    const r = await pedirHtml(urlParte)
    if ('fallo' in r) return { ok: false, razon: 'no-respondio', detalle: `${urlParte}: ${r.fallo}` }
    if (r.status !== 200) return { ok: false, razon: 'no-respondio', detalle: `la parte respondió ${r.status} en ${urlParte}` }
    htmlParte = r.cuerpo
  }

  const extraido = extraerArticulo(htmlParte, num)
  if (!extraido) {
    if (!new RegExp(ANCLA_ARTICULO, 'i').test(htmlParte)) {
      throw new CanarioError(`la parte ${parte} del Senado ya no trae anclas de artículo`)
    }
    return {
      ok: false,
      razon: 'no-existe',
      detalle:
        `el artículo ${num} no está en el articulado publicado de "${archivo}" (parte ${parte}): ` +
        `el portal lo omite tanto del índice como del texto`,
    }
  }

  return {
    ok: true,
    archivo,
    numero: num,
    texto: extraido.texto,
    url: `${urlParte}#${num}`,
    actualizacion: fechaDeActualizacion(htmlParte),
    tachados: extraido.tachados,
  }
}

export type ResultadoDocumento =
  | { ok: true; archivo: string; texto: string; url: string; actualizacion: string; tachados: boolean }
  | { ok: false; razon: 'no-respondio' | 'formato'; detalle: string }

/** Lee la portada HTML de un código o ley del Senado cuando se accede por `ref: senado:<archivo>`. */
export async function documento(archivo: string): Promise<ResultadoDocumento> {
  const url = `${BASE_SENADO}/${archivo}.html`
  const r = await pedirHtml(url)
  if ('fallo' in r) return { ok: false, razon: 'no-respondio', detalle: `${url}: ${r.fallo}` }
  if (r.status !== 200) return { ok: false, razon: 'no-respondio', detalle: `la norma respondió ${r.status} en ${url}` }
  const $ = cargar(r.cuerpo)
  $('select, script, style, header, footer, nav').remove()
  const cuerpo = $.html()
  const limpio = limpiar(cuerpo)
  if (!limpio.texto) throw new CanarioError(`la página del Senado (${url}) llegó vacía tras limpiar`)
  return {
    ok: true,
    archivo,
    texto: limpio.texto,
    url,
    actualizacion: fechaDeActualizacion(r.cuerpo),
    tachados: limpio.tachados,
  }
}