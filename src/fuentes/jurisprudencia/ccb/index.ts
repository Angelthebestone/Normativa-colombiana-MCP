import { z } from 'zod'
import { cuerpoDeBytes } from '../../../nucleo/documento/lectura.ts'
import { pedir, pedirBytes, pedirOk } from '../../../nucleo/http/index.ts'
import { sinDatosDePersonas } from '../../../nucleo/parse/cedulas.ts'
import { CanarioError, exigir } from '../../../nucleo/parse/errores.ts'
import { jsonConForma } from '../../../nucleo/parse/json.ts'
import { DocumentoPdf } from '../../../nucleo/pdf/documento.ts'
import { sinMembretesDePagina } from '../../../nucleo/pdf/membretes.ts'
import { textoDePagina } from '../../../nucleo/pdf/texto/index.ts'

const BIBLIOTECA = 'https://bibliotecadigital.ccb.org.co'
const API = `${BIBLIOTECA}/server/api`
// Comunidad «C. Laudos Arbitrales» de la biblioteca (medido el 2026-12-25: 623 laudos con «arrendamiento»).
const LAUDOS = '3beaa692-cecf-44c7-b0e8-d4179d228431'
const TOPE_DE_TEXTO = 100_000
// Un laudo de 18 MB ya se midió el 2026-12-29; por encima se deja el TEXT cortado y el aviso.
const TOPE_PDF = 32 * 1024 * 1024
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

const VALORES = z.array(z.object({ value: z.string() }))
const ITEM = z.object({ uuid: z.string(), handle: z.string(), name: z.string(), metadata: z.record(VALORES) })
const RESULTADO = z.object({
  _embedded: z.object({
    searchResult: z.object({
      page: z.object({ totalElements: z.number() }),
      _embedded: z.object({ objects: z.array(z.object({ _embedded: z.object({ indexableObject: ITEM }) })) }),
    }),
  }),
})
const FICHEROS = z.array(z.object({ name: z.string().optional(), sizeBytes: z.number().optional(), _links: z.object({ content: z.object({ href: z.string().url() }) }) }))
const CON_FICHEROS = ITEM.extend({
  _embedded: z.object({
    bundles: z.object({ _embedded: z.object({ bundles: z.array(z.object({ name: z.string(), _embedded: z.object({ bitstreams: z.object({ _embedded: z.object({ bitstreams: FICHEROS }) }) }) })) }) }),
  }),
})

export type Laudo = {
  readonly id: string
  readonly url: string
  readonly titulo: string
  readonly radicado: string
  readonly fecha: string
  readonly contrato: string
  readonly temas: ReadonlyArray<string>
}

function laudoDe({ uuid, handle, name, metadata }: z.output<typeof ITEM>): Laudo {
  const valores = (clave: string): string[] => (metadata[clave] ?? []).map((v) => v.value.trim()).filter(Boolean)
  return {
    id: uuid,
    url: `${BIBLIOTECA}/handle/${handle}`,
    titulo: valores('dc.title')[0] ?? name,
    radicado: valores('dc.description.radicado')[0] ?? '',
    fecha: valores('dc.date.issued')[0] ?? '',
    contrato: valores('dc.subject.contrato')[0] ?? '',
    temas: valores('dc.subject.proposal'),
  }
}

export type Filtros = { readonly texto?: string; readonly desde?: string; readonly hasta?: string; readonly pagina: number; readonly limite: number }

export async function buscar({ texto, desde, hasta, pagina, limite }: Filtros): Promise<{ total: number; items: Laudo[] }> {
  const params = new URLSearchParams({ scope: LAUDOS, dsoType: 'item', page: String(pagina - 1), size: String(limite), sort: texto ? 'score,desc' : 'dc.date.issued,desc' })
  if (texto) params.set('query', texto)
  if (desde || hasta) params.set('f.dateIssued', `[${desde ?? '*'} TO ${hasta ?? '*'}],equals`)
  const { cuerpo } = await pedirOk('La biblioteca de la CCB', `${API}/discover/search/objects?${params}`, { accept: 'application/json' })
  const r = jsonConForma(RESULTADO, cuerpo, 'la biblioteca de la CCB')._embedded.searchResult
  return { total: r.page.totalElements, items: r._embedded.objects.map((o) => laudoDe(o._embedded.indexableObject)) }
}

function textoDelPdf(bytes: Uint8Array): string {
  const doc = new DocumentoPdf(bytes)
  const paginas = doc.paginas.map((p) => textoDePagina(doc, p).texto.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n'))
  return sinMembretesDePagina(paginas).replace(/\n{3,}/g, '\n\n').trim()
}

async function textoDelPdfOficial(item: z.output<typeof CON_FICHEROS>): Promise<string | undefined> {
  const originales = item._embedded.bundles._embedded.bundles.find((b) => b.name === 'ORIGINAL')?._embedded.bitstreams._embedded.bitstreams ?? []
  const pdf = originales.find((b) => /\.pdf$/i.test(b.name ?? ''))
  const href = pdf?._links.content.href
  if (!href || (pdf.sizeBytes ?? 0) > TOPE_PDF) return undefined
  if (new URL(href).origin !== BIBLIOTECA) throw new CanarioError(`el PDF del laudo de la CCB apunta fuera de ${BIBLIOTECA}`)
  const bajado = await pedirBytes(href, { plazo: 120_000, efimero: true })
  if (bajado.status !== 200 || bajado.datos.length > TOPE_PDF || bajado.datos.subarray(0, 4).toString() !== '%PDF') return undefined
  const leido = cuerpoDeBytes(bajado.datos, href)
  const texto = leido.texto ? textoDelPdf(bajado.datos) : ''
  return texto.length >= TOPE_DE_TEXTO / 2 ? texto : undefined
}

/** El laudo con su texto, o `undefined` si el id no está en la biblioteca. Sin texto extraído, `texto` queda vacío. */
export async function leer(id: string): Promise<(Laudo & { readonly texto: string; readonly cortado?: boolean }) | undefined> {
  exigir(UUID.test(id), `«id» de la CCB es el que da una lista (un identificador como "c702635f-e961-425a-af22-5beb0078e7d9"): recibí «${id}».`)
  const r = await pedir(`${API}/core/items/${id}?embed=bundles/bitstreams`, { accept: 'application/json' })
  if (r.status === 404) return undefined
  if (r.status !== 200) throw new Error(`La biblioteca de la CCB respondió ${r.status} al pedir el laudo ${id}.`)
  const item = jsonConForma(CON_FICHEROS, r.cuerpo, 'la ficha del laudo de la CCB')
  const textos = item._embedded.bundles._embedded.bundles.find((b) => b.name === 'TEXT')?._embedded.bitstreams._embedded.bitstreams ?? []
  // El primer TEXT puede ser un extracto vacío; el OCR u otro bitstream del mismo bundle trae el laudo (medido el 2026-12-29).
  const elegido = [...textos].sort((a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0) || Number(/ocr/i.test(b.name ?? '')) - Number(/ocr/i.test(a.name ?? '')))[0]
  const href = elegido?._links.content.href
  if (!href) return { ...laudoDe(item), texto: '' }
  if (new URL(href).origin !== BIBLIOTECA) throw new CanarioError(`el texto del laudo de la CCB apunta fuera de ${BIBLIOTECA}`)
  const { cuerpo } = await pedirOk('La biblioteca de la CCB', href, { accept: 'text/plain' })
  // La biblioteca corta el texto extraído en 100.000 caracteres: el laudo sigue en su PDF.
  if (cuerpo.length < TOPE_DE_TEXTO) return { ...laudoDe(item), texto: sinDatosDePersonas(cuerpo).trim() }
  const pdf = await textoDelPdfOficial(item)
  if (pdf) return { ...laudoDe(item), texto: sinDatosDePersonas(pdf) }
  return { ...laudoDe(item), texto: sinDatosDePersonas(cuerpo).trim(), cortado: true }
}
