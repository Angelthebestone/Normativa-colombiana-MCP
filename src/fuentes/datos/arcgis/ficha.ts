import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import type { Dato, Registro } from '../../../nucleo/dominios/portal.ts'
import { sinDatosPersonales } from '../../../nucleo/parse/cedulas.ts'
import { esPersonal, notaDeOmitidas } from '../personales.ts'
import { escribirFilas, notaDeFilas, recortar } from '../celdas.ts'
import type { Campos, ConsultaDatos } from '../tipos.ts'
import { tituloServicio } from './busqueda.ts'
import { errorArcgis, texto, traerJson, type Campo, type ConError, type ConfigArcgis, type ConsultaJson } from './rest.ts'
import { columnasUtiles, describirFecha, filtroFecha } from './filtros.ts'
import { columnasTerritoriales, filtroTerritorio } from './territorio.ts'

type CapaRef = Campos<'id' | 'name' | 'type'>
type MetaServicio = ConError & Campos<'layers' | 'tables' | 'serviceDescription' | 'description' | 'copyrightText'>
type CampoJson = Campos<'name' | 'alias' | 'type'>
type FeatureJson = Campos<'attributes'>

const MAX_CAPAS_LISTADAS = 10
const MAX_TEXTO = 320

function partirId(id: string): { readonly servicio: string; readonly capa?: string } {
  const m = /^(.+\/(?:FeatureServer|MapServer))(?:\/(\d+))?$/.exec(id)
  if (!m?.[1]) throw new ArgumentoInvalidoError(`El identificador «${id}» no corresponde a un servicio ArcGIS REST válido.`)
  return { servicio: m[1], capa: m[2] }
}

function resolverCapa(meta: MetaServicio, pedida: string | undefined, que: string): { readonly capaId: string; readonly capas: ReadonlyArray<CapaRef> } {
  if (!Array.isArray(meta.layers) && !Array.isArray(meta.tables)) throw new CanarioError(`${que}: el servicio ya no trae "layers" ni "tables"`)
  const capas = [...(Array.isArray(meta.layers) ? (meta.layers as ReadonlyArray<CapaRef>) : []), ...(Array.isArray(meta.tables) ? (meta.tables as ReadonlyArray<CapaRef>) : [])]
  if (pedida !== undefined) {
    if (capas.some((c) => String(c.id) === pedida)) return { capaId: pedida, capas }
    const hay = capas.map((c) => `${String(c.id)}: ${texto(c.name) ?? '?'}`).join('; ')
    throw new ArgumentoInvalidoError(`El servicio no tiene la capa ${pedida}. Capas que sí tiene: ${hay}.`)
  }
  // Un grupo de capas no tiene campos: elegirlo se leería como un portal roto.
  const primera = capas.find((c) => texto(c.id) !== undefined && c.type !== 'Group Layer')
  if (!primera) throw new CanarioError(`${que}: el servicio no declara capas ni tablas consultables`)
  return { capaId: String(primera.id), capas }
}

function camposDe(raw: unknown, que: string): ReadonlyArray<Campo> {
  if (!Array.isArray(raw)) throw new CanarioError(`${que}: la consulta ya no trae "fields"`)
  return (raw as ReadonlyArray<CampoJson>).flatMap((c) => {
    const nombre = texto(c.name)
    const tipo = texto(c.type)
    return nombre && tipo ? [{ nombre, alias: texto(c.alias) ?? nombre, tipo }] : []
  })
}

// ArcGIS manda las fechas en milisegundos; una fecha sin hora llega a las 00:00 UTC o a la medianoche de Bogotá.
function valorDe({ tipo }: Campo, v: unknown): unknown {
  if (tipo !== 'esriFieldTypeDate' || typeof v !== 'number') return typeof v === 'string' ? texto(v) : v
  const [dia = '', hora = ''] = new Date(v).toISOString().split('T')
  return /^0[05]:00:00/.test(hora) ? dia : `${dia} ${hora.slice(0, 5)} UTC`
}

function celdasDe({ attributes }: FeatureJson, campos: ReadonlyArray<Campo>): ReadonlyArray<readonly [string, unknown]> {
  const obj = typeof attributes === 'object' && attributes !== null ? (attributes as Readonly<Record<string, unknown>>) : {}
  return columnasUtiles(campos).map((c) => [c.alias, valorDe(c, obj[c.nombre])] as const)
}

function filtrosDe(campos: ReadonlyArray<Campo>): string {
  const territorio = columnasTerritoriales(campos)
  const admitidos = [describirFecha(campos), territorio.length ? `territorio (${territorio.join(', ')})` : undefined].filter(Boolean)
  return admitidos.length ? `admite ${admitidos.join('; ')}` : 'no admite filtros de fecha ni territorio'
}

type Consulta = { readonly campos: ReadonlyArray<Campo>; readonly omitidas: ReadonlyArray<string>; readonly features: ReadonlyArray<FeatureJson>; readonly hayMas: boolean; readonly nota?: string }

async function consultarCapa(cfg: ConfigArcgis, urlCapa: string, extra: ConsultaDatos): Promise<Consulta> {
  const que = `${cfg.descriptor.nombre} (${urlCapa})`
  const metaCapa = await traerJson<ConsultaJson>(`${urlCapa}?f=json`, que)
  if (metaCapa.error) throw errorArcgis(que, metaCapa.error)
  const todos = camposDe(metaCapa.fields, que)
  const campos = todos.filter((c) => !esPersonal(c.nombre, c.alias))
  const omitidas = todos.filter((c) => !campos.includes(c)).map((c) => c.alias)
  const fecha = filtroFecha(campos, extra)
  const terr = await filtroTerritorio({ url: urlCapa, que, campos }, extra.territorio)
  const where = [fecha.clausula, terr.clausula].filter(Boolean).join(' AND ') || '1=1'
  // Sin un orden único, dos páginas seguidas repiten y saltan filas.
  const unico = todos.find((c) => c.tipo === 'esriFieldTypeOID')
  const orden: Record<string, string> = unico ? { orderByFields: unico.nombre } : {}
  const params = new URLSearchParams({ ...orden, where, outFields: omitidas.length ? campos.map((c) => c.nombre).join(',') : '*', returnGeometry: 'false', resultOffset: String(extra.tramo.desde), resultRecordCount: String(extra.tramo.cuantos + 1), f: 'json' })
  const res = await traerJson<ConsultaJson>(`${urlCapa}/query?${params.toString()}`, que)
  if (res.error) throw new Error(`${que} no permitió la consulta paginada (${texto(res.error.message) ?? 'error del servidor'}). Prueba otra capa o consulta el enlace oficial.`)
  if (!Array.isArray(res.features)) throw new CanarioError(`${que}: la consulta ya no trae "features"`)
  const features = res.features as ReadonlyArray<FeatureJson>
  return { campos, omitidas, features: features.slice(0, extra.tramo.cuantos), hayMas: features.length > extra.tramo.cuantos || res.exceededTransferLimit === true, nota: [fecha.nota, terr.nota].filter(Boolean).join(' ') || undefined }
}

export async function leerArcgis(cfg: ConfigArcgis, id: string, extra: ConsultaDatos): Promise<Registro | undefined> {
  if (extra.palabras) throw new ArgumentoInvalidoError(`${cfg.descriptor.nombre} no admite «palabras» junto con ref: admite desde/hasta y territorio si la capa los publica.`)
  const { servicio, capa } = partirId(id)
  const urlServicio = `${cfg.descriptor.portal}/${servicio}`
  const que = `${cfg.descriptor.nombre} (${servicio})`
  const meta = await traerJson<MetaServicio>(`${urlServicio}?f=json`, que)
  // ArcGIS contesta HTTP 200 con un error dentro: un servicio que no existe no es un portal roto.
  if (meta.error?.code === 404) return undefined
  if (meta.error) throw errorArcgis(que, meta.error)
  const { capaId, capas } = resolverCapa(meta, capa, que)
  const urlCapa = `${urlServicio}/${capaId}`
  const { campos, omitidas, features, hayMas, nota } = await consultarCapa(cfg, urlCapa, extra)
  const nombreCapa = texto(capas.find((c) => String(c.id) === capaId)?.name) ?? `Capa ${capaId}`
  // Proveedor y otras capas solo se escriben si constan: su ausencia no es un dato que falte.
  const proveedor = texto(meta.copyrightText)
  const descripcion = recortar(texto(meta.serviceDescription) ?? texto(meta.description), MAX_TEXTO)
  const otras = capas.slice(0, MAX_CAPAS_LISTADAS).map((c) => `${String(c.id)}: ${texto(c.name) ?? '?'}`).join('; ')
  const columnas = columnasUtiles(campos).map((c) => (c.alias === c.nombre ? c.nombre : `${c.nombre} (${c.alias})`)).join(', ')
  const datos: Dato[] = [
    ...(proveedor ? [['Proveedor', proveedor] as const] : []),
    ['Capa consultada', `${capaId} (${nombreCapa})`],
    ['Descripción', descripcion && sinDatosPersonales(descripcion)],
    ...(capas.length > 1 ? [['Otras capas del servicio', `${otras}${capas.length > MAX_CAPAS_LISTADAS ? ` (+${capas.length - MAX_CAPAS_LISTADAS})` : ''}`] as const] : []),
    ['Filtros admitidos', filtrosDe(campos)],
    ...(features.length ? [] : [['Columnas', columnas] as const]),
    ...escribirFilas(features, extra.tramo, (f) => celdasDe(f, campos)),
  ]
  const notas = [notaDeFilas(features.length, extra.tramo, hayMas), nota, notaDeOmitidas(omitidas)].filter((n): n is string => Boolean(n))
  return { id: `${servicio}/${capaId}`, titulo: `${tituloServicio(servicio.replace(/\/(?:FeatureServer|MapServer)$/, ''))} — ${nombreCapa}`, datos, enlace: urlCapa, notas }
}
