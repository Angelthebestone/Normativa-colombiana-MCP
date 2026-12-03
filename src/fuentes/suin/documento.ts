import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar, textoDe } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios as plano } from '../../nucleo/parse/texto.ts'
import { pedir } from '../../nucleo/http.ts'
import { LEXIS, enlaceSuin } from './enlace.ts'

const DOCUMENTOS = `${LEXIS}/suin-search/api/documentos/`

export type Afectacion = { articulo: string; accion: string; por: string }

export type DocumentoSuin = {
  id: string
  titulo: string
  epigrafe: string
  estado: string
  entidad: string
  url: string
  texto: string
  modificaciones: Afectacion[]
  jurisprudencia: Afectacion[]
  notasVigencia: string[]
  fechas: Record<string, string>
}

type RespuestaDocumento = {
  success?: boolean
  data?: {
    id?: number | string
    textoHtml?: string | null
    vigencia?: string | null
    epigrafe?: string | null
    entidadEmisora?: string | null
  } | null
}

// En normas el articulado es el último div; en providencias se lee el cuerpo sin barra.
// Devuelve el espacio tras "Artículo N." ("Artículo 10.Régimen") para el índice de artículos.
export function documentoDe(json: RespuestaDocumento | null | undefined, id: string): DocumentoSuin {
  const d = json?.data
  if (!d || typeof d.textoHtml !== 'string') throw new CanarioError('el documento de SUIN no trae data.textoHtml')
  const $ = cargar(d.textoHtml)

  const afectaciones = (sel: string): Afectacion[] =>
    $(sel)
      .find('li.resumenvigencias')
      .toArray()
      .flatMap((li) => {
        const articulo = plano($(li).children('b').first().text()).replace(/:$/, '')
        return $(li)
          .find('li.referencia')
          .toArray()
          .map((ref) => {
            const por = plano($(ref).find('a').last().text())
            return { articulo, accion: plano(plano($(ref).text()).replace(por, '')), por }
          })
      })
  const modificaciones = afectaciones('[id$=ResumenNotasVigencia]')
  const jurisprudencia = afectaciones('[id$=ResumenAfectacionesJurisp]')
  const notasVigencia = $('#tablita > ul.resumenvigencias > li.referencia')
    .toArray()
    .map((li) => plano($(li).text()))
    .filter(Boolean)

  // Las fechas van en parejas de párrafos (rótulo, valor) en la tabla del estado de vigencia.
  const fechas: Record<string, string> = {}
  const parrafos = $('table#toc p')
    .toArray()
    .map((p) => plano($(p).text()))
  parrafos.forEach((p, i) => {
    const valor = parrafos[i + 1] ?? ''
    if (/^Fecha de /i.test(p) && /^\d{2}\/\d{2}\/\d{4}$/.test(valor)) fechas[p] = valor
  })

  const titulo = plano($('#titulotipo').text())
  let texto: string
  if (titulo) {
    texto = textoDe(cargar(`<main>${$.html($('body').children('div').last())}</main>`), 'main')
  } else {
    $('header, #toolPanel, #toolFab, .slider, table#toc, [style*="display: none"]').remove()
    texto = textoDe($, 'body')
  }
  texto = texto.replace(/(\b(?:ART[IÍ]CULO|Art[ií]culo)\s+\d+[A-Za-z]?\s*[°ºo]?\.)(?=[^\s\d])/g, '$1 ')

  return {
    id,
    titulo,
    // En las providencias el API manda el texto literal "null" en todos estos campos (medido el 2026-10-14).
    epigrafe: d.epigrafe === 'null' ? '' : plano(d.epigrafe ?? ''),
    estado: d.vigencia === 'null' ? '' : plano(d.vigencia ?? ''),
    entidad: d.entidadEmisora === 'null' ? '' : plano(d.entidadEmisora ?? ''),
    url: enlaceSuin(id),
    texto,
    modificaciones,
    jurisprudencia,
    notasVigencia,
    fechas,
  }
}

export async function documento(
  id: string,
  deps: { pedir?: typeof pedir } = {},
): Promise<DocumentoSuin | null> {
  if (!/^\d+$/.test(id)) throw new Error(`Id de SUIN inválido: "${id}". Es numérico, el de buscar_normas.`)
  const r = await (deps.pedir ?? pedir)(`${DOCUMENTOS}${id}`, 60_000, 'application/json')
  if (r.status === 204 || (r.status === 200 && !r.cuerpo.trim())) return null
  if (r.status !== 200) throw new Error(`SUIN-Juriscol respondió ${r.status} al pedir el documento ${id}.`)
  let json: RespuestaDocumento
  try {
    json = JSON.parse(r.cuerpo) as RespuestaDocumento
  } catch {
    throw new CanarioError('el documento de SUIN no llegó como JSON')
  }
  return documentoDe(json, id)
}
