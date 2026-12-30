import { pedirOk, VERSION } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { textoDeFragmento } from '../../../nucleo/parse/texto.ts'
import { lineasDeNorma } from '../texto.ts'
import type { Linea } from '../tipos.ts'

export const URL_DECRETO = 'https://www.planalto.gov.br/ccivil_03/_ato2007-2010/2009/decreto/d6759.htm'
// planalto corta la conexión si el User-Agent no empieza por Mozilla (medido el 2026-12-29): aprobado solo para este dominio.
const AGENTE = `Mozilla/5.0 (compatible; normativa-colombia-mcp/${VERSION})`

const ANCLA = (n: string): RegExp => new RegExp(`LIVRO(?:\\s|&nbsp;|<[^>]*>)+${n}(?![IVX])`, 'g')

// El portal muestra las redacciones derogadas tachadas, junto a la nueva.
const sinTachado = (html: string): string => html.replace(/<(strike|s|del)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')

/** El Livro VI (infracciones y penalidades) del Regulamento Aduaneiro, sin el texto tachado. */
export async function libroSexto(): Promise<ReadonlyArray<Linea>> {
  const { cuerpo } = await pedirOk('planalto.gov.br', URL_DECRETO, { cabeceras: { 'User-Agent': AGENTE } })
  // La primera aparición de cada rótulo puede ser la del índice: se toma la última del VI y la siguiente del VII.
  const desde = [...cuerpo.matchAll(ANCLA('VI'))].at(-1)?.index ?? -1
  const hasta = [...cuerpo.matchAll(ANCLA('VII'))].find((m) => m.index > desde)?.index ?? -1
  if (desde < 0 || hasta <= desde) throw new CanarioError('planalto: el Decreto 6.759 ya no trae los rótulos del Livro VI y VII')
  const texto = textoDeFragmento(sinTachado(cuerpo.slice(desde, hasta)))
  return lineasDeNorma({
    titulo: 'Decreto n.º 6.759/2009 (Regulamento Aduaneiro), Livro VI',
    texto,
    version: 'texto publicado por planalto.gov.br al consultar, en portugués, sin las redacciones tachadas',
    enlace: URL_DECRETO,
  })
}
