import { pedirOk } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { textoDeFragmento } from '../../../nucleo/parse/texto.ts'
import { lineasDeNorma } from '../texto.ts'
import type { Linea } from '../tipos.ts'

export const URL_REGLAMENTO = 'https://xzfg.moj.gov.cn/front/law/detail?LawID=1457'
const QUIEN = 'xzfg.moj.gov.cn (Ministerio de Justicia de China)'

/** El reglamento de sanciones aduaneras en chino, con la última fecha de su historial. */
export async function reglamentoDeSanciones(): Promise<ReadonlyArray<Linea>> {
  const { cuerpo } = await pedirOk(QUIEN, URL_REGLAMENTO)
  const desde = cuerpo.indexOf('class="law-chapter"')
  const fechas = [...cuerpo.matchAll(/class="month-title\b[^"]*"[^>]*>\s*(\d{4}-\d\d-\d\d)\s*</g)].map((m) => m[1]!)
  const texto = textoDeFragmento(cuerpo.slice(cuerpo.indexOf('>', desde) + 1)).split('返回 顶部')[0]!.split('返回顶部')[0]!.trim()
  if (desde < 0 || !fechas.length || !texto.includes('第一条')) throw new CanarioError(`${QUIEN}: el reglamento ya no trae su texto o su historial`)
  return lineasDeNorma({
    titulo: '中华人民共和国海关行政处罚实施条例 (reglamento de sanciones administrativas aduaneras)',
    texto,
    version: `versión con historial hasta ${fechas.sort().at(-1)}, en chino, según xzfg.moj.gov.cn`,
    enlace: URL_REGLAMENTO,
  })
}
