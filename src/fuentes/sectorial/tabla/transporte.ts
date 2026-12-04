import type * as cheerio from 'cheerio/slim'
import type { AnyNode } from 'domhandler'

import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { filtrarPorTipo } from '../../../nucleo/norma/identidad.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { anioBogota } from '../../../nucleo/fecha.ts'
import { regulador, type ActoSectorial, type OpcionesSectorial } from '../adaptador.ts'
import { avisoDeRecorte, enPaginaServida, porTexto, recorteDe } from '../listado.ts'

const SUPERTRANSPORTE = 'https://www.supertransporte.gov.co'
const RUTA_RESOLUCIONES = '/index.php/resoluciones-generales/'

const anioDe = (s: string): string => s.match(/\b(19|20)\d{2}\b/)?.[0] ?? ''

function leerResolucion($: cheerio.CheerioAPI, nodo: cheerio.Cheerio<AnyNode>): ActoSectorial | null {
  const $n = $(nodo)
  // El enlace del ícono (imagen) viene primero; el del título es a.boton-enlace-activo.
  const a = $n.find('a.boton-enlace-activo[href*="/documentos/"]').first()
  const href = a.attr('href') ?? ''
  if (!href) return null
  const titulo = colapsarEspacios(a.text())
  const parrafos = $n
    .find('p')
    .map((_, p) => colapsarEspacios($(p).text()))
    .get()
    .filter(Boolean)
  const fecha =
    parrafos.find((t) => /\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/i.test(t)) ?? ''
  const epigrafe = parrafos.find((t) => t && t !== fecha) ?? ''
  // El tipo se lee del título («Supertransporte expide la Resolución 14306 de 2024»).
  const tipo = titulo.match(/\b(?:la\s+)?(resoluci[oó]n|circular|decreto|ley)\b/i)?.[1] ?? 'Resolución'
  const numero = titulo.match(/(?:resoluci[oó]n|circular|decreto|ley)\s*(?:n[°o]\.?|no\.?)?\s*([\d]{2,6})/i)?.[1] ?? ''
  return {
    tipo,
    numero,
    anio: anioDe(`${titulo} ${fecha}`),
    fecha: fecha.replace(/^Fecha de resoluci[oó]n:\s*/i, ''),
    epigrafe,
    url: href.startsWith('http') ? href : new URL(href, SUPERTRANSPORTE).toString(),
  }
}

async function buscar(opts: OpcionesSectorial) {
  const anio = opts.anio ?? String(anioBogota())
  const url = `${SUPERTRANSPORTE}${RUTA_RESOLUCIONES}${anio}/`
  const r = await pedir(url, 60_000)
  if (r.status === 404) throw new Error(`La Supertransporte no publica resoluciones del año ${anio} en su portal.`)
  if (r.status !== 200) throw new Error(`El portal de la Supertransporte respondió ${r.status}.`)

  const $ = cargar(r.cuerpo)
  const resoluciones = $('.tab-resolutions .resolution')
  if (!resoluciones.length) throw new CanarioError('no se encontró el listado de resoluciones (.tab-resolutions .resolution)')
  const items = resoluciones
    .map((_, el) => leerResolucion($, $(el)))
    .get()
    .filter((x): x is ActoSectorial => x !== null)
  if (!items.length) throw new CanarioError('el listado de resoluciones no trajo ninguna fila con enlace')

  const xs = porTexto(items, opts.texto, (a) => `${a.tipo} ${a.numero} ${a.anio} ${a.fecha} ${a.epigrafe}`)
  const delTipo = filtrarPorTipo(xs, opts.tipo)
  const mostrados = enPaginaServida(delTipo, recorteDe(opts).limite)
  const aviso = avisoDeRecorte(delTipo.length, mostrados.length, 'limite')
  return { items: mostrados, total: delTipo.length, url, ...(aviso ? { nota: aviso } : {}) }
}

export const supertransporte = regulador({
  id: 'supertransporte',
  nombre: 'Superintendencia de Transporte',
  sector: 'transporte, tránsito e infraestructura',
  portal: `${SUPERTRANSPORTE}/index.php/transparencia-normatividad/`,
  tiposDocumento: ['Resolución', 'Circular'],
  advertencia:
    'Cubre las resoluciones y circulares que la Supertransporte publica por año en su portal (resoluciones ' +
    'generales y circulares). NO cubre la Biblioteca Jurídica (un iframe a una aplicación con backend de ' +
    'acceso restringido), ni las circulares conjuntas con otras entidades, ni documentos sin listado anual. ' +
    'Los enlaces son PDF: este adaptador no lee el texto del documento.',
  buscar,
})
