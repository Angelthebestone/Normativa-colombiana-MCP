import { pedir, pedirBytes } from '../../../nucleo/http/index.ts'
import type { PaginasSinTexto } from '../../../nucleo/pdf/ilegibles.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { radicadoOMuere } from '../../../nucleo/citas/index.ts'
import { textoDePdf } from '../../../nucleo/pdf/texto/index.ts'
import { porRadicado } from './busqueda.ts'
import { enlaceProvidencia } from './enlaces.ts'
import type { IdProvidencia, Providencia } from './providencia.ts'

export type TextoProvidencia = {
  texto: string
  paginas: number
  urlVisor: string
  fichero: string
  ilegibles: PaginasSinTexto
}

export async function obtenerTexto(token: string): Promise<TextoProvidencia | null> {
  const urlVisor = enlaceProvidencia(token)
  const r = await pedir(urlVisor, 90_000)
  if (r.status !== 200) return null

  const m = r.cuerpo.match(/VerProvidenciaViewer\.init\([^,]+,\s*(\{[\s\S]*?\})\s*\)/)
  if (!m) return null
  const cfg = jsonDe<{ url?: string; filename?: string; forceZip?: boolean }>(
    m[1]!.replace(/\\u0026/g, '&'),
    'la configuración del visor de SAMAI',
  )
  if (!cfg.url) return null

  const fichero = cfg.filename ?? ''
  if (cfg.forceZip || !/\.pdf($|\?)/i.test(cfg.url)) {
    return { texto: '', paginas: 0, urlVisor, fichero, ilegibles: { paginas: [], total: 0 } }
  }

  const pdf = await pedirBytes(cfg.url, 120_000)
  if (pdf.status !== 200) return null

  const leido = textoDePdf(pdf.datos)
  return {
    texto: leido.texto.trim(),
    paginas: leido.totalPaginas,
    urlVisor,
    fichero,
    ilegibles: { paginas: leido.ilegibles, total: leido.totalPaginas },
  }
}

export async function textoPorId(id: IdProvidencia): Promise<{ readonly prov: Providencia; readonly doc: TextoProvidencia | null } | null> {
  const { items } = await porRadicado(radicadoOMuere(id.slice(0, id.indexOf(':'))).formateado)
  const prov = items.find((p) => p.id === id)
  if (!prov) return null
  return { prov, doc: await obtenerTexto(prov.token) }
}
