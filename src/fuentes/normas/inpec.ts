/** Lector de fichas Liferay Document Library (`view_file/...`) del INPEC. */
import { pedir } from '../../nucleo/http/index.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../nucleo/parse/texto.ts'
import { exigirOrigen } from '../sectorial/adaptador.ts'
import { avisoEscaneo, textoDePdfSectorial } from '../sectorial/documentos/pdf.ts'
import { inpec } from '../sectorial/tabla/penitenciario.ts'
import { deSectorial } from './actos.ts'
import { refDe, type FuenteNorma, type Lectura } from './tipos.ts'

async function resolverDescarga(urlPagina: string): Promise<{ readonly titulo: string; readonly pdfUrl: string }> {
  if (/\/documents\//i.test(urlPagina)) {
    return { titulo: `Acto del ${inpec.nombre}`, pdfUrl: urlPagina }
  }
  const r = await pedir(urlPagina, 25_000)
  if (r.status !== 200) throw new Error(`El portal del INPEC respondió ${r.status} al leer ${urlPagina}.`)
  const $ = cargar(r.cuerpo)
  const titulo = colapsarEspacios($('h1, h2.header-title, .taglib-header .header-title').first().text()) || `Acto del ${inpec.nombre}`
  const href = $('a[href*="/documents/"]')
    .filter((_, a) => /descargar|download=true/i.test(`${$(a).text()} ${$(a).attr('href') ?? ''}`))
    .first()
    .attr('href')
    ?.trim()
  if (!href) throw new CanarioError(`la ficha del INPEC (${urlPagina}) ya no incluye enlace /documents/ de descarga`)
  return { titulo, pdfUrl: exigirOrigen(inpec, new URL(href, urlPagina).toString()).toString() }
}

async function leer(urlDocumento: string): Promise<Lectura> {
  const url = exigirOrigen(inpec, urlDocumento).toString()
  const { titulo, pdfUrl } = await resolverDescarga(url)
  const leido = await textoDePdfSectorial(inpec, pdfUrl)
  return {
    titulo,
    url,
    urlPdf: pdfUrl,
    ficha: [],
    texto: 'escaneo' in leido ? '' : leido.texto,
    ...('escaneo' in leido ? { sinTexto: avisoEscaneo(pdfUrl) } : { ilegibles: leido.ilegibles }),
  }
}

export const INPEC: FuenteNorma = {
  ...deSectorial(inpec),
  leer: (ref) => leer(refDe(ref, 'sectorial').url),
}
