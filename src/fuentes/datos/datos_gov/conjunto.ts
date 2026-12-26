import type { Dato } from '../../../nucleo/dominios/portal.ts'
import { Memoria } from '../../../nucleo/cache/memoria.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { ArgumentoInvalidoError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma } from '../../../nucleo/parse/json.ts'
import { cuerpoSocrata } from '../../../nucleo/socrata.ts'
import { esPersonal } from '../personales.ts'
import type { Columna } from './columnas.ts'
import { urlVista } from './consulta.ts'
import { columnasDeVista, esDatasetTabular, fechaEpoch, metaVista, totalFilasDe, VistaSchema, type Vista } from './esquema.ts'

/** De los metadatos de un conjunto, solo lo que puede recordarse: nada de valores de ejemplo ni de columnas personales. */
export type Conjunto = {
  readonly id: string
  readonly titulo: string
  readonly datos: ReadonlyArray<Dato>
  readonly actualizado?: string
  readonly total?: string
  readonly columnas: ReadonlyArray<Columna>
  readonly omitidas: ReadonlyArray<string>
}

// Cada página de filas volvía a pedir los metadatos; diez minutos cubren una paginación.
const TTL_CONJUNTO_MS = 10 * 60_000
const recordados = new Memoria<Conjunto>({ entradas: 32 })

const datosDe = (v: Vista): ReadonlyArray<Dato> => {
  const proveedor = v.attribution?.trim() || metaVista(v, 'Información de la Entidad', 'Nombre de la Entidad')
  return [
    ['Proveedor', proveedor && `${proveedor} (datos.gov.co solo lo aloja)`],
    ['Categoría', v.category?.trim() || undefined],
    ['Cobertura geográfica', metaVista(v, 'Información de Datos', 'Cobertura Geográfica')],
    ['Frecuencia', metaVista(v, 'Información de Datos', 'Frecuencia de Actualización')],
  ]
}

function filtrar(v: Vista, id: string): Conjunto {
  if (!esDatasetTabular(v)) {
    throw new ArgumentoInvalidoError(`El recurso ${id} («${v.name}») es de tipo «${v.assetType ?? v.viewType}», no un dataset tabular consultable en datos.gov.co.`)
  }
  const todas = columnasDeVista(v)
  const columnas = todas.filter((c) => !esPersonal(c.fieldName, c.name))
  const omitidas = todas.filter((c) => !columnas.includes(c)).map((c) => c.name)
  const actualizado = fechaEpoch(v.rowsUpdatedAt ?? v.viewLastModified)
  return { id: v.id, titulo: v.name.trim(), datos: datosDe(v), actualizado, total: totalFilasDe(v), columnas, omitidas }
}

/** El esquema de un conjunto sin lo personal; `undefined` si no existe. */
export async function abrirConjunto(id: string): Promise<Conjunto | undefined> {
  const recordado = recordados.obtener(id)
  if (recordado) return recordado
  // Los metadatos traen valores de ejemplo de cada columna, cédulas incluidas, y el portal no deja pedirlos sin ellas: no se guardan (abreSesion).
  const r = await pedir(urlVista(id), { accept: 'application/json', abreSesion: true })
  if (r.status === 404) return undefined
  const que = `datos.gov.co (metadatos ${id})`
  return recordados.poner(id, filtrar(jsonConForma(VistaSchema, cuerpoSocrata(r, que), que), id), TTL_CONJUNTO_MS)
}
