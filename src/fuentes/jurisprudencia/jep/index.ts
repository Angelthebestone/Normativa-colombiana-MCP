import { z } from 'zod'
import { cuerpoDeBytes, leerActo } from '../../../nucleo/documento/lectura.ts'
import { pedirBytes, pedirOk } from '../../../nucleo/http/index.ts'
import { DocumentoPdf } from '../../../nucleo/pdf/documento.ts'
import { sinMembretesDePagina } from '../../../nucleo/pdf/membretes.ts'
import { textoDePagina } from '../../../nucleo/pdf/texto/index.ts'
import type { Lectura } from '../../../nucleo/norma/fuente.ts'
import { sinDatosDePersonas } from '../../../nucleo/parse/cedulas.ts'
import { CanarioError, exigir } from '../../../nucleo/parse/errores.ts'
import { jsonConForma, TEXTO_OPCIONAL_RECORTADO } from '../../../nucleo/parse/json.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'

const API = 'https://gestionrelatoria.jep.gov.co/api/searchdoc'
const RELATORIA = 'https://relatoria.jep.gov.co'
// El campo que consulta la página pública; sin `field` la API responde 422 (medido el 2026-12-25).
const CAMPO = 'texto_providencia'
const ORIGEN = { nombre: 'la relatoría de la JEP', dominios: [RELATORIA] }
const RUTA = /^documentos\/(?!.*\.\.)[^?#]+\.(?:pdf|docx?)$/i

const HIT = z.object({
  _source: z.object({ hipervinculo: TEXTO_OPCIONAL_RECORTADO, tipo_documento: TEXTO_OPCIONAL_RECORTADO, fecha_documento: TEXTO_OPCIONAL_RECORTADO, radicado_documento: TEXTO_OPCIONAL_RECORTADO, sala_seccion: TEXTO_OPCIONAL_RECORTADO, expediente: TEXTO_OPCIONAL_RECORTADO, palabras_clave: TEXTO_OPCIONAL_RECORTADO }),
})
// «reponse» es como la escribe el portal.
const RESPUESTA = z.object({ reponse: z.object({ hits: z.object({ total: z.object({ value: z.number() }), hits: z.array(HIT) }) }) })

export type Providencia = {
  readonly ruta?: string
  readonly url?: string
  readonly tipo: string
  readonly fecha: string
  readonly radicado: string
  readonly sala: string
  readonly expediente: string
  readonly claves: string
}

const urlDe = (ruta: string): string => `${RELATORIA}/${encodeURI(ruta)}`

/** Providencias cuyo texto contiene las palabras; los nombres de personas que trae la ficha no se devuelven. */
export async function buscar(texto: string, pagina: number, limite: number): Promise<{ total: number; items: Providencia[] }> {
  const url = `${API}?${new URLSearchParams({ text: texto, field: CAMPO, page: String(pagina), per_page: String(limite) })}`
  const { cuerpo } = await pedirOk('La relatoría de la JEP', url)
  const { total, hits } = jsonConForma(RESPUESTA, cuerpo, 'la relatoría de la JEP').reponse.hits
  const items = hits.map(({ _source: s }): Providencia => {
    const ruta = s.hipervinculo && RUTA.test(s.hipervinculo) ? s.hipervinculo : undefined
    return {
      ruta,
      url: ruta && urlDe(ruta),
      tipo: s.tipo_documento || 'Providencia',
      fecha: s.fecha_documento ?? '',
      radicado: s.radicado_documento ?? '',
      sala: s.sala_seccion ?? '',
      expediente: /^(?:undefined|null)$/i.test(s.expediente ?? '') ? '' : (s.expediente ?? ''),
      claves: colapsarEspacios(s.palabras_clave ?? ''),
    }
  })
  if (items.length && !items.some((p) => p.ruta)) throw new CanarioError('la relatoría de la JEP ya no trae hipervinculo a documentos/')
  return { total: total.value, items }
}

/** El documento publicado de una providencia, por la ruta que da la búsqueda. */
export async function leer(ruta: string): Promise<Lectura> {
  exigir(RUTA.test(ruta), `«ruta» de la JEP es la que da una lista, como "documentos/providencias/…/nombre.pdf": recibí «${ruta}».`)
  if (!/\.pdf$/i.test(ruta)) {
    const lectura = await leerActo(ORIGEN, urlDe(ruta))
    return { ...lectura, texto: sinDatosDePersonas(lectura.texto) }
  }
  const url = urlDe(ruta)
  const pdf = await pedirBytes(url)
  if (pdf.status !== 200) throw new Error(`El PDF de la JEP respondió ${pdf.status}.`)
  const cuerpo = cuerpoDeBytes(pdf.datos, url)
  if (!cuerpo.texto) return { titulo: `Acto de ${ORIGEN.nombre}`, url, ficha: [], ...cuerpo }
  const doc = new DocumentoPdf(pdf.datos)
  const paginas = doc.paginas.map((p) => textoDePagina(doc, p).texto.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n'))
  return {
    titulo: `Acto de ${ORIGEN.nombre}`,
    url,
    texto: sinDatosDePersonas(sinMembretesDePagina(paginas).replace(/\n{3,}/g, '\n\n').trim()),
    ficha: [],
    ilegibles: cuerpo.ilegibles,
    urlPdf: cuerpo.urlPdf,
  }
}
