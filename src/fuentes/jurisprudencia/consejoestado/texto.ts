import { pedir, pedirBytes } from '../../../nucleo/http/index.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { radicadoOMuere } from '../../../nucleo/citas/index.ts'
import { porRadicado } from './busqueda.ts'
import { enlaceProvidencia } from './enlaces.ts'
import type { IdProvidencia, Providencia } from './providencia.ts'

export type TextoProvidencia = { texto: string; paginas: number; urlVisor: string; fichero: string }

export async function obtenerTexto(token: string): Promise<TextoProvidencia | null> {
  const urlVisor = enlaceProvidencia(token)
  const r = await pedir(urlVisor, 90_000)
  if (r.status !== 200) return null

  // La URL del blob suelta en el HTML va sin firma (409 PublicAccessNotPermitted); la firmada viene en init.
  const m = r.cuerpo.match(/VerProvidenciaViewer\.init\([^,]+,\s*(\{[\s\S]*?\})\s*\)/)
  if (!m) return null
  const cfg = jsonDe<{ url?: string; filename?: string; forceZip?: boolean }>(
    m[1]!.replace(/\\u0026/g, '&'),
    'la configuración del visor de SAMAI',
  )
  if (!cfg.url) return null

  const fichero = cfg.filename ?? ''
  // Algunas actuaciones van comprimidas o en otro formato: decirlo vale más que devolver basura.
  if (cfg.forceZip || !/\.pdf($|\?)/i.test(cfg.url)) {
    return { texto: '', paginas: 0, urlVisor, fichero }
  }

  const pdf = await pedirBytes(cfg.url, 120_000)
  if (pdf.status !== 200) return null

  // Diferido (~200 KB); unpdf y no liteparse porque .mcpb viaja sin node_modules (sin binarios nativos).
  const { extractText, getDocumentProxy } = await import('unpdf')
  const doc = await getDocumentProxy(new Uint8Array(pdf.datos))
  const { totalPages, text } = await extractText(doc, { mergePages: true })
  const texto = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
  return { texto, paginas: totalPages, urlVisor, fichero }
}

// El token caduca en una hora; el id no. Se pide un token nuevo buscando el radicado (búsqueda en copia una hora).
export async function textoPorId(id: IdProvidencia): Promise<{ readonly prov: Providencia; readonly doc: TextoProvidencia | null } | null> {
  const { items } = await porRadicado(radicadoOMuere(id.slice(0, id.indexOf(':'))).formateado)
  const prov = items.find((p) => p.id === id)
  if (!prov) return null
  return { prov, doc: await obtenerTexto(prov.token) }
}
