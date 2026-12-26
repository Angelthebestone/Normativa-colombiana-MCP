import { z } from 'zod'
import type { Registro } from '../../../nucleo/dominios/portal.ts'
import { diaDe } from '../../../nucleo/fecha.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { textoONada } from '../../../nucleo/parse/texto.ts'
import { conjuntoDe } from '../../../nucleo/socrata.ts'
import type { Columna } from './columnas.ts'
import { PORTAL_DATOS_GOV } from './consulta.ts'

export const CategoriasSchema = z.object({
  results: z.array(z.object({ domain_category: z.string(), count: z.number() })),
})

const CampoMetaSchema = z.object({ key: z.string(), value: z.string() })

const ResultadoCatalogoSchema = z.object({
  resource: z.object({
    id: z.string(),
    name: z.string(),
    type: z.string(),
    attribution: z.string().nullish(),
    updatedAt: z.string().nullish(),
    data_updated_at: z.string().nullish(),
  }),
  classification: z.object({
    domain_category: z.string().nullish(),
    domain_metadata: z.array(CampoMetaSchema).optional(),
  }).optional(),
  permalink: z.string().nullish(),
})

export const CatalogoSchema = z.object({
  results: z.array(ResultadoCatalogoSchema),
  resultSetSize: z.number(),
})

const ColumnaVistaSchema = z.object({
  fieldName: z.string(),
  name: z.string(),
  dataTypeName: z.string(),
  cachedContents: z.object({ count: z.string().optional() }).optional(),
})

export const VistaSchema = z.object({
  id: z.string(),
  name: z.string(),
  assetType: z.string().optional(),
  viewType: z.string().optional(),
  displayType: z.string().optional(),
  attribution: z.string().nullish(),
  category: z.string().nullish(),
  rowsUpdatedAt: z.number().optional(),
  viewLastModified: z.number().optional(),
  metadata: z.object({
    custom_fields: z.record(z.record(z.string())).optional(),
  }).optional(),
  columns: z.array(ColumnaVistaSchema).optional(),
})

type ResultadoCatalogo = z.output<typeof ResultadoCatalogoSchema>
export type Vista = z.output<typeof VistaSchema>

export const fechaEpoch = (seg: number | undefined): string | undefined =>
  seg === undefined ? undefined : new Date(seg * 1000).toISOString().slice(0, 10)

export const esDatasetTabular = (v: Vista): boolean =>
  (v.assetType === undefined || v.assetType === 'dataset') && v.viewType === 'tabular' && (v.displayType === undefined || !/map|story|href/i.test(v.displayType))

const metaCatalogo = (r: ResultadoCatalogo, sufijo: string): string | undefined =>
  textoONada(r.classification?.domain_metadata?.find((m) => m.key.endsWith(sufijo))?.value)

export function registroDeCatalogo(r: ResultadoCatalogo): Registro {
  const enlace = textoONada(r.permalink)
  return {
    id: r.resource.id,
    titulo: r.resource.name.trim(),
    datos: [
      ['Proveedor', textoONada(r.resource.attribution) ?? metaCatalogo(r, 'Nombre-de-la-Entidad')],
      ['Categoría', textoONada(r.classification?.domain_category)],
      ['Cobertura geográfica', metaCatalogo(r, 'Cobertura-Geográfica')],
      ['Frecuencia', metaCatalogo(r, 'Frecuencia-de-Actualización')],
      ['Actualización', diaDe(r.resource.data_updated_at) ?? diaDe(r.resource.updatedAt)],
    ],
    enlace: enlace?.startsWith(`${PORTAL_DATOS_GOV}/`) ? enlace : conjuntoDe(r.resource.id),
  }
}

export const metaVista = (v: Vista, seccion: string, clave: string): string | undefined => textoONada(v.metadata?.custom_fields?.[seccion]?.[clave])

export function columnasDeVista(v: Vista): ReadonlyArray<Columna> {
  if (!v.columns?.length) throw new CanarioError(`datos.gov.co (dataset ${v.id}): el esquema no trae columnas`)
  return v.columns
}

export function totalFilasDe(v: Vista): string | undefined {
  const count = v.columns?.[0]?.cachedContents?.count
  return count && /^\d+$/.test(count) ? count : undefined
}
