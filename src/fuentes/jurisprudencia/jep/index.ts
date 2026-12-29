import { z } from 'zod'
import { leerActo } from '../../../nucleo/documento/lectura.ts'
import { pedirBytes, pedirOk } from '../../../nucleo/http/index.ts'
import { DocumentoPdf } from '../../../nucleo/pdf/documento.ts'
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

/** Quita líneas iguales en al menos la mitad de las páginas: membrete repetido del PDF de la JEP (medido el 2026-12-29). */
function sinMembretes(paginas: ReadonlyArray<string>): string {
  if (paginas.length < 2) return paginas.join('\n')
  const cuenta = new Map<string, number>()
  for (const pagina of paginas) {
    for (const linea of new Set(pagina.split('\n').map((l) => l.trim()).filter(Boolean))) cuenta.set(linea, (cuenta.get(linea) ?? 0) + 1)
  }
  const minimo = Math.max(2, Math.ceil(paginas.length / 2))
  const membrete = new Set([...cuenta].filter(([, n]) => n >= minimo).map(([l]) => l))
  return paginas.map((p) => p.split('\n').filter((l) => !membrete.has(l.trim())).join('\n')).join('\n')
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
  const doc = new DocumentoPdf(pdf.datos)
  const paginas = doc.paginas.map((p) => textoDePagina(doc, p))
  const texto = sinMembretes(paginas.map((p) => p.texto.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n'))).replace(/\n{3,}/g, '\n\n').trim()
  return {
    titulo: `Acto de ${ORIGEN.nombre}`,
    url,
    texto: sinDatosDePersonas(texto),
    ficha: [],
    ilegibles: { paginas: paginas.flatMap((p, i) => (p.ilegible ? [i + 1] : [])), total: paginas.length },
  }
}
