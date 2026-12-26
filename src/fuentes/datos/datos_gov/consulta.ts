import { entreFechas } from '../../../nucleo/parse/soql.ts'
import type { ConsultaDatos, FiltroDatos } from '../tipos.ts'
import type { Columna, EsquemaDataset } from './columnas.ts'

const HOST_DATOS = 'www.datos.gov.co'
export const PORTAL_DATOS_GOV = `https://${HOST_DATOS}`
const CATALOGO = 'https://api.us.socrata.com/api/catalog/v1'

export const ID_SOCRATA = /^[a-z0-9]{4}-[a-z0-9]{4}$/

export const URL_CATEGORIAS = `${CATALOGO}/domain_categories?domains=${HOST_DATOS}`

// El catálogo desempata al azar (medido el 2026-12-24: dos llamadas iguales cambian de orden): las páginas salen de una misma ventana, que la caché conserva.
export const VENTANA_CATALOGO = 50

export function urlCatalogo(filtro: FiltroDatos, desde: number, categoria?: string): string {
  const params = new URLSearchParams({
    domains: HOST_DATOS,
    only: 'datasets',
    limit: String(2 * VENTANA_CATALOGO + 1),
    offset: String(desde),
  })
  if (categoria) {
    params.set('search_context', HOST_DATOS)
    params.set('categories', categoria)
  }
  const palabras = [filtro.palabras, !categoria ? filtro.tema : undefined].filter(Boolean).join(' ')
  if (palabras) params.set('q', palabras)
  return `${CATALOGO}?${params.toString()}`
}

export const urlVista = (id: string): string => `${PORTAL_DATOS_GOV}/api/views/${id}.json`

/** Sin rango de fechas pedido, las filas salen de la más reciente a la más antigua. */
export const masReciente = (e: EsquemaDataset, c: ConsultaDatos): boolean => Boolean(e.fecha) && !c.desde && !c.hasta

// `:id` desempata: sin un orden único, dos páginas seguidas repiten y saltan filas. Sin `NULL LAST`: en SECOP II tardaba 26 s frente a 0,9 (medido el 2026-12-24).
function ordenDe(esquema: EsquemaDataset, c: ConsultaDatos): string {
  const columna = esquema.fecha ?? esquema.territorio.codMpio ?? esquema.territorio.codDpto
  if (!columna) return ':id'
  const sentido = masReciente(esquema, c) ? 'DESC' : 'ASC'
  return `${columna.fieldName} ${sentido}, :id`
}

type Filas = { readonly consulta: ConsultaDatos; readonly where?: string; readonly q?: string; readonly select?: ReadonlyArray<Columna> }

/** Los parámetros SoQL de la página de filas pedida. */
export function consultaDeFilas(esquema: EsquemaDataset, { consulta, where, q, select }: Filas): Readonly<Record<string, string>> {
  const donde = [...(esquema.fecha ? entreFechas(esquema.fecha.fieldName, consulta) : []), where].filter(Boolean)
  return {
    $limit: String(consulta.tramo.cuantos + 1),
    $offset: String(consulta.tramo.desde),
    // Sin datos personales que omitir se piden todas: la lista alargaría la URL sin necesidad.
    ...(select && { $select: select.map((c) => c.fieldName).join(',') }),
    ...(q ? { $q: q } : {}),
    ...(donde.length ? { $where: donde.join(' AND ') } : {}),
    $order: ordenDe(esquema, consulta),
  }
}
