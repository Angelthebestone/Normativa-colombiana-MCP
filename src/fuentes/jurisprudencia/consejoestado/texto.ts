import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { pedir, pedirBytes } from '../../../nucleo/http.ts'
import { enlaceProvidencia } from './enlaces.ts'

export type TextoProvidencia = { texto: string; paginas: number; urlVisor: string; fichero: string }

/**
 * Texto por el token del buscador: `VerProvidencia.aspx?tokenDocumento=<JWT>` genera una URL firmada (SAS de Azure,
 * una hora) donde está el PDF; la ficha del proceso sí pide anti-robot. El token caduca, así que para citar vale el
 * radicado.
 */
export async function obtenerTexto(token: string): Promise<TextoProvidencia | null> {
  const urlVisor = enlaceProvidencia(token)
  const r = await pedir(urlVisor, 90_000)
  if (r.status !== 200) return null

  // El visor recibe su configuración en un `init` con JSON literal, y ahí viaja la URL firmada. La URL del
  // blob que aparece suelta en el HTML va SIN firma y responde 409 PublicAccessNotPermitted.
  const m = r.cuerpo.match(/VerProvidenciaViewer\.init\([^,]+,\s*(\{[\s\S]*?\})\s*\)/)
  if (!m) return null
  let cfg: { url?: string; filename?: string; forceZip?: boolean }
  try {
    cfg = JSON.parse(m[1]!.replace(/\\u0026/g, '&')) as typeof cfg
  } catch {
    throw new CanarioError('el visor de SAMAI cambió el formato de su configuración')
  }
  if (!cfg.url) return null

  const fichero = cfg.filename ?? ''
  // Algunas actuaciones van comprimidas o en otro formato: decirlo vale más que devolver basura.
  if (cfg.forceZip || !/\.pdf($|\?)/i.test(cfg.url)) {
    return { texto: '', paginas: 0, urlVisor, fichero }
  }

  const pdf = await pedirBytes(cfg.url, 120_000)
  if (pdf.status !== 200) return null

  // En diferido: solo esta herramienta lo necesita y son ~200 KB. Es `unpdf` y no @llamaindex/liteparse, el
  // doble de rápido (417 frente a 884 ms en 36 páginas), porque ese trae un binario NATIVO por plataforma y el
  // .mcpb viaja sin node_modules: respondía «Failed to load native module for win32-x64» en un directorio limpio.
  const { extractText, getDocumentProxy } = await import('unpdf')
  const doc = await getDocumentProxy(new Uint8Array(pdf.datos))
  const { totalPages, text } = await extractText(doc, { mergePages: true })
  const texto = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
  return { texto, paginas: totalPages, urlVisor, fichero }
}
