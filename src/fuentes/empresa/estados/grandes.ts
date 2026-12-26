import { z } from 'zod'
import type { Dato } from '../../../nucleo/dominios/portal.ts'
import { conForma } from '../../../nucleo/parse/json.ts'
import { filasDe } from '../../../nucleo/socrata.ts'

// «10.000 Empresas más Grandes del País»: cifras en billones de pesos, incluye vigiladas por otras superintendencias (medido el 2026-12-25).
export const GRANDES = '6cat-2gcs'
const QUE = 'Las 10.000 empresas más grandes (Supersociedades, datos.gov.co)'

const EMPRESA = z.object({
  raz_n_social: z.string(),
  supervisor: z.string().optional(),
  ingresos_operacionales: z.string().optional(),
  ganancia_p_rdida: z.string().optional(),
  total_activos: z.string().optional(),
  total_pasivos: z.string().optional(),
  total_patrimonio: z.string().optional(),
  a_o_de_corte: z.string(),
})
type Empresa = z.infer<typeof EMPRESA>

const renglonDe = (e: Empresa): string => {
  const cifras = [['activo', e.total_activos], ['pasivo', e.total_pasivos], ['patrimonio', e.total_patrimonio], ['ingresos', e.ingresos_operacionales], ['ganancia (pérdida)', e.ganancia_p_rdida]]
  const escritas = cifras.map(([nombre, v]) => `${nombre} ${v ?? 'no publicado'}`).join('; ')
  return `${e.a_o_de_corte.replace(/\.0+$/, '')} · ${e.raz_n_social} (supervisa ${e.supervisor ?? 'sin dato'}): ${escritas}`
}

export async function datosDeGrandes(nit: string): Promise<ReadonlyArray<Dato>> {
  const filas = await filasDe(GRANDES, { $select: Object.keys(EMPRESA.shape).join(','), $where: `nit=${nit}`, $order: 'a_o_de_corte DESC', $limit: '20' }, QUE)
  if (!filas.length) return []
  return [['No reporta estados NIIF a Supersociedades; está en las 10.000 empresas más grandes (billones de COP)', `\n${filas.map((f) => renglonDe(conForma(EMPRESA, f, `${QUE}:`))).join('\n')}`]]
}
