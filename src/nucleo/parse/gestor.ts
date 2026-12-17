import * as cheerio from 'cheerio/slim'
import { segmentar } from '../norma/documento.ts'
import { CanarioError } from './errores.ts'
import { cargar, textoDe } from './limpieza.ts'
import { colapsarEspacios, paraComparar, sinTildes } from './texto.ts'

export const BASE_GESTOR = 'https://www.funcionpublica.gov.co/eva/gestornormativo'

export type Resultado = { id: string; titulo: string; resumen: string; url: string }

// El portal no ordena por pertinencia: `termino` elige el resumen más cercano.
function enlacesDeNormas(html: string, termino = ''): Resultado[] {
  const $ = cargar(html)
  const aguja = paraComparar(termino)
  const vistos = new Set<string>()

  return $('a[href*="norma.php?i="]')
    .map((_, el) => {
      const $a = $(el)
      const id = ($a.attr('href') ?? '').replace(/\D/g, '')

      const partes = $a
        .find('li')
        .map((__, li) => $(li).text().replace(/\s+/g, ' ').trim())
        .get()
        .filter(Boolean)
      const parrafos = partes.length
        ? partes
        : $a
            .find('p')
            .map((__, p) => $(p).text().replace(/\s+/g, ' ').trim())
            .get()
            .filter(Boolean)

      const pertinente = aguja ? parrafos.find((t) => sinTildes(t).toLowerCase().includes(aguja)) : undefined
      const resumen = pertinente ?? parrafos.join(' ')

      // Sin <h5> el título y el resumen quedan pegados ("Ley 87 de 1993Establece…").
      let titulo = $a.find('h5').text().replace(/\s+/g, ' ').trim()
      if (!titulo) {
        const todo = $a.text().replace(/\s+/g, ' ').trim()
        titulo = (resumen && todo.endsWith(resumen) ? todo.slice(0, -resumen.length) : todo).trim()
      }

      return { id, titulo, resumen, url: `${BASE_GESTOR}/norma.php?i=${id}` }
    })
    .get()
    .filter((r) => {
      if (!r.id || vistos.has(r.id)) return false // los listados repiten normas
      vistos.add(r.id)
      return true
    })
}

export function parseResultados(html: string, termino = ''): { total: number; items: Resultado[] } {
  const m = html.match(/encontrados:\s*(\d+)/i)
  if (!m) throw new CanarioError('no aparece "Número de documentos encontrados"')
  const total = Number(m[1])
  const items = enlacesDeNormas(html, termino)
  if (total > 0 && items.length === 0) throw new CanarioError('hay resultados pero ningún enlace de norma')
  return { total, items }
}

// Un archivo que el Gestor enlaza dentro del texto («VER ANEXO 4»); `articulo` es el rótulo del bloque donde aparece, o "" si va antes del primero.
type AnexoEnlazado = { readonly articulo: string; readonly rotulo: string; readonly ruta: string }

export type Norma = {
  id: string
  titulo: string
  fechas: Record<string, string>
  temas: { tema: string; subtema: string; restrictor: string }[]
  texto: string
  url: string
  urlPdf: string
  anexos: ReadonlyArray<AnexoEnlazado>
}

// Medido el 2026-12-06 en el Decreto 1625/2016: 14 enlaces `documentos/<archivo>` (13 PDF y 1 DOCX) dentro del articulado.
const ANEXO = 'div.descripcion-contenido a[href^="documentos/"]'
const RUTA_DE_ANEXO = /^documentos\/[A-Za-z0-9_.%()+-]+\.(?:pdf|docx?)$/i
const MARCA_DE_ANEXO = /⟦ANEXO (\d+)⟧/g

type Enlace = { readonly rotulo: string; readonly ruta: string }

function marcarAnexos($: cheerio.CheerioAPI): ReadonlyArray<Enlace> {
  const enlaces: Enlace[] = []
  $(ANEXO).each((_, a) => {
    const ruta = $(a).attr('href') ?? ''
    if (!RUTA_DE_ANEXO.test(ruta)) return
    // El texto del enlace a veces es la propia URL: entonces el rótulo es el nombre del archivo.
    const texto = colapsarEspacios($(a).text())
    const rotulo = /^https?:/i.test(texto) || !texto ? ruta.slice('documentos/'.length) : texto
    $(a).after(` ⟦ANEXO ${enlaces.length}⟧`)
    enlaces.push({ rotulo, ruta })
  })
  return enlaces
}

function anexosPorArticulo(texto: string, enlaces: ReadonlyArray<Enlace>): ReadonlyArray<AnexoEnlazado> {
  const dueno = new Map<number, string>()
  for (const b of segmentar(texto).bloques) for (const m of b.texto.matchAll(MARCA_DE_ANEXO)) dueno.set(Number(m[1]), b.rotulo)
  const vistos = new Set<string>()
  const anexos: AnexoEnlazado[] = []
  enlaces.forEach((e, i) => {
    const articulo = dueno.get(i) ?? ''
    const clave = `${articulo}|${e.ruta}`
    if (vistos.has(clave)) return
    vistos.add(clave)
    anexos.push({ articulo, ...e })
  })
  return anexos
}

/** Marca de una imagen del texto (tabla, fórmula o gráfico) que no tiene equivalente en texto plano. */
export const IMAGEN_NO_REPRODUCIDA = '[Imagen no reproducida en texto'

// El art. 240 del E.T. trae tablas como <img>; sin marca quedaba «así:» ante una tabla ausente (medido el 2026-12-15).
function marcarImagenes($: cheerio.CheerioAPI): void {
  $('div.descripcion-contenido img, div.col-lg-9 img').each((_, img) => {
    const src = $(img).attr('src') ?? ''
    if (!src) return
    const url = new URL(src, `${BASE_GESTOR}/`).toString()
    $(img).replaceWith(`${IMAGEN_NO_REPRODUCIDA} (tabla, fórmula o gráfico): ${url}]`)
  })
}

// Constitución, 2026-12-16: el texto reformado de «Norma Anterior» trae su «ARTÍCULO 64.» y abría un bloque duplicado.
function aplanarPestanas($: cheerio.CheerioAPI): void {
  $('button[onclick*="mostrar_ocultar_jurisprudencia"]').each((_, boton) => {
    const $boton = $(boton)
    // El <div> no cabe dentro del <p> del botón: el parser lo saca y deja de ser su hermano.
    const numero = /\((\d+)\)/.exec($boton.attr('onclick') ?? '')?.[1]
    const $tarjeta = $(`#juris${numero ?? ''}`)
    $tarjeta.children('.card-header').remove()
    if (/norma anterior/i.test($boton.text())) {
      const $primero = $tarjeta.find('p').first()
      ;($primero.length ? $primero : $tarjeta).prepend('TEXTO ANTERIOR: ')
    }
    $boton.remove()
  })
}

export function parseNorma(html: string, id: string): Norma {
  const $ = cargar(html)
  const titulo = $('h2.titulo-norma').text().trim()
  if (!titulo) throw new CanarioError('no se encontró h2.titulo-norma')

  const fechas: Record<string, string> = {}
  $('#collapseOne p').each((_, el) => {
    const t = $(el).text().trim()
    const i = t.indexOf(':')
    if (i > 0) fechas[t.slice(0, i).trim()] = t.slice(i + 1).trim()
  })

  const temas: Norma['temas'] = []
  let tema = ''
  let subtema = ''
  $('#collapseTwo').find('h5,h6,p').each((_, el) => {
    const $e = $(el)
    const t = $e.text().replace(/\s+/g, ' ').trim()
    if (!t) return
    if (el.tagName === 'h5') tema = t
    else if (el.tagName === 'h6') subtema = t.replace(/^-\s*Subtema:\s*/i, '')
    else temas.push({ tema, subtema, restrictor: t })
  })

  const enlaces = marcarAnexos($)
  marcarImagenes($)
  aplanarPestanas($)
  // `.descripcion-contenido` excluye el .alert legal hermano; `col-lg-9` es respaldo.
  const marcado = textoDe($, 'div.descripcion-contenido') || textoDe($, 'div.col-lg-9')
  return {
    id,
    titulo,
    fechas,
    temas,
    texto: marcado.replace(/ ?⟦ANEXO \d+⟧/g, ''),
    url: `${BASE_GESTOR}/norma.php?i=${id}`,
    urlPdf: `${BASE_GESTOR}/norma_pdf.php?i=${id}`,
    anexos: enlaces.length ? anexosPorArticulo(marcado, enlaces) : [],
  }
}

export function parseOpciones(html: string, idSelect: string): { id: string; nombre: string }[] {
  const $ = cheerio.load(html)
  const $sel = $(`#${idSelect}`)
  if (!$sel.length) throw new CanarioError(`no existe el select #${idSelect} en la consulta avanzada`)
  return $sel
    .find('option')
    .map((_, el) => ({ id: ($(el).attr('value') ?? '').trim(), nombre: $(el).text().trim() }))
    .get()
    .filter((o) => o.id && o.nombre)
}
