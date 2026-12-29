import { escribirFilas, notaDeFilas, recortar, esPersonal, notaDeOmitidas } from '../celdas.ts'
import { palabrasDe, raiz, terminosDe, type Campos, type ConsultaDatos, type FiltroDatos } from '../filtros.ts'
import { type ColumnasTerritorio, filtrarTerritorio, type FuenteTerritorio, nivelesDe } from '../territorio.ts'
import { type Dato, type Pagina, paginaDe, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import type { DescriptorFuente } from '../../../nucleo/dominios/tipos.ts'
import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { sinDatosPersonales } from '../../../nucleo/parse/cedulas.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { decodificarEntidades, paraComparar, textoONada } from '../../../nucleo/parse/texto.ts'

export type ConfigArcgis = {
  readonly descriptor: DescriptorFuente
  readonly carpetas: ReadonlyArray<string>
  readonly ejemploId: string
  /** El portal responde `?f=sitemap` vacío: hay que listar sus carpetas una a una. */
  readonly sinSitemap?: true
  /** Palabras que nombran al portal entero y que sus servicios no repiten. */
  readonly propias?: ReadonlyArray<string>
}

export type Campo = { readonly nombre: string; readonly alias: string; readonly tipo: string }

/** ArcGIS contesta HTTP 200 con el fallo dentro. */
export type ConError = { readonly error?: Campos<'code' | 'message'> }

export type ConsultaJson = ConError & Campos<'fields' | 'features' | 'exceededTransferLimit'>

// Las de auditoría (quién y cuándo editó la fila en el servidor) no son datos del conjunto: «created_date» no es la fecha del registro.
export const CAMPOS_OMITIDOS = new Set(['objectid', 'fid', 'oid', 'globalid', 'shape', 'shape__area', 'shape__length', 'st_area(shape)', 'st_length(shape)', 'ruleid', 'created_user', 'created_date', 'last_edited_user', 'last_edited_date', 'creationdate', 'creator', 'editdate', 'editor'])

export const texto = (v: unknown): string | undefined => textoONada(typeof v === 'string' ? v.replace(/<[^>]+>/g, ' ') : v)

export const errorArcgis = (que: string, { code, message }: Campos<'code' | 'message'>): Error =>
  new Error(`${que} respondió error ${texto(code) ?? ''}: ${texto(message) ?? 'sin detalle'}.`)

export async function traerJson<T>(url: string, que: string): Promise<T> {
  return jsonDe<T>(cuerpoOk(await pedir(url, { accept: 'application/json', plazo: 30_000 }), que), que)
}

const CAMPOS_ANIO = ['anio', 'ano', 'year', 'vigencia', 'periodo']
const DIA_MS = 86_400_000

type Filtro = { readonly clausula?: string; readonly nota?: string }

const diaSiguiente = (fecha: string): string => new Date(Date.parse(fecha) + DIA_MS).toISOString().slice(0, 10)

// «hasta» incluye el día entero: `<= DATE` dejaba fuera todo lo posterior a las 00:00.
const porFecha = ({ nombre }: Campo, { desde, hasta }: ConsultaDatos): Filtro => ({
  clausula: [desde && `${nombre} >= DATE '${desde}'`, hasta && `${nombre} < DATE '${diaSiguiente(hasta)}'`].filter(Boolean).join(' AND '),
})

function porAnio({ nombre, tipo }: Campo, { desde, hasta }: ConsultaDatos): Filtro {
  const [inicio, fin] = [desde?.slice(0, 4), hasta?.slice(0, 4)]
  // En texto se acota por los dos lados: «2022_s1» entra en 2022 y «Largo plazo» no es un año posterior a ninguno.
  const partes = tipo === 'esriFieldTypeString'
    ? [`${nombre} >= '${inicio ?? '1'}'`, `${nombre} < '${fin ? Number(fin) + 1 : '3'}'`]
    : [inicio && `${nombre} >= ${inicio}`, fin && `${nombre} <= ${fin}`]
  const rango = [inicio && `desde ${inicio}`, fin && `hasta ${fin}`].filter(Boolean).join(' ')
  return { clausula: partes.filter(Boolean).join(' AND '), nota: `La capa publica año (${nombre}) y no fecha completa: entran años enteros, ${rango}.` }
}

export const columnasUtiles = (campos: ReadonlyArray<Campo>): ReadonlyArray<Campo> => campos.filter((c) => !CAMPOS_OMITIDOS.has(c.nombre.toLowerCase()))

const columnaTemporal = (utiles: ReadonlyArray<Campo>): { readonly fecha?: Campo; readonly anio?: Campo } => ({
  fecha: utiles.find((c) => c.tipo === 'esriFieldTypeDate'),
  anio: utiles.find((c) => CAMPOS_ANIO.includes(c.nombre.toLowerCase())),
})

/** Con qué columna filtraría «desde»/«hasta», para la ficha. */
export function describirFecha(campos: ReadonlyArray<Campo>): string | undefined {
  const { fecha, anio } = columnaTemporal(columnasUtiles(campos))
  if (fecha) return `desde/hasta (${fecha.nombre})`
  return anio ? `desde/hasta por años enteros (${anio.nombre})` : undefined
}

export function filtroFecha(campos: ReadonlyArray<Campo>, extra: ConsultaDatos): Filtro {
  if (!extra.desde && !extra.hasta) return {}
  const utiles = columnasUtiles(campos)
  const { fecha, anio } = columnaTemporal(utiles)
  if (fecha) return porFecha(fecha, extra)
  if (anio) return porAnio(anio, extra)
  throw new ArgumentoInvalidoError(`Esta capa no publica dimensión temporal para «desde»/«hasta». Campos disponibles: ${utiles.map((c) => c.nombre).join(', ')}.`)
}

const NOMBRES: Readonly<Record<keyof ColumnasTerritorio, ReadonlyArray<string>>> = {
  codMpio: ['cod_dane_mpio', 'cod_mpio', 'mpio_cdpmp', 'codigo_municipio', 'divipola', 'cod_dane'],
  nomMpio: ['municipio', 'municipios', 'nom_mpio', 'nombre_mpio', 'mpio_cnmbr'],
  codDpto: ['cod_depart', 'cod_depto', 'dpto_ccdgo', 'cod_dpto', 'codigo_dpto'],
  nomDpto: ['departamen', 'departamento', 'departamentos', 'nom_depto', 'dpto_cnmbr', 'nombre_depto'],
}
const ENTEROS = new Set(['esriFieldTypeInteger', 'esriFieldTypeSmallInteger', 'esriFieldTypeDouble'])

type ClausulaTerritorio = { readonly clausula?: string; readonly nota?: string }

export type Capa = { readonly url: string; readonly que: string; readonly campos: ReadonlyArray<Campo> }

function columnasDe(campos: ReadonlyArray<Campo>): ColumnasTerritorio {
  return Object.fromEntries(
    Object.entries(NOMBRES).flatMap(([rol, nombres]) => {
      const c = campos.find((x) => nombres.includes(x.nombre.toLowerCase()))
      return c ? [[rol, { campo: c.nombre, numerica: ENTEROS.has(c.tipo) }]] : []
    }),
  )
}

/** Las columnas por las que se puede filtrar territorio en una capa. */
export function columnasTerritoriales(campos: ReadonlyArray<Campo>): ReadonlyArray<string> {
  const columnas = columnasDe(campos)
  const usadas = [...nivelesDe(columnas).flatMap((n) => [n.nombre, n.codigo]), columnas.codMpio]
  return [...new Set(usadas.flatMap((c) => (c ? [c.campo] : [])))]
}

function sinDimension(limpio: string, campos: ReadonlyArray<Campo>): ArgumentoInvalidoError {
  const admitidos = columnasTerritoriales(campos)
  const ayuda = admitidos.length ? `Dimensiones territoriales de esta capa: ${admitidos.join(', ')}.` : `Esta capa no publica dimensión territorial. Campos disponibles: ${campos.map((c) => c.nombre).join(', ')}.`
  return new ArgumentoInvalidoError(`No puedo aplicar territorio=«${limpio}» en esta capa. ${ayuda}`)
}

// Una sola consulta con OR para municipio y departamento: cada petición de más es un segundo de cola.
const distintasDe = ({ url, que }: Capa): FuenteTerritorio['distintas'] => async (consultas) => {
  const campos = [...new Set(consultas.flatMap((c) => c.campos))]
  const where = consultas.map((c) => c.donde).join(' OR ')
  const params = new URLSearchParams({ where, outFields: campos.join(','), returnDistinctValues: 'true', returnGeometry: 'false', f: 'json' })
  const res = await traerJson<ConsultaJson>(`${url}/query?${params.toString()}`, que)
  if (res.error) throw new Error(`${que} no permitió buscar el nombre (${texto(res.error.message) ?? 'error del servidor'}). Usa el código DANE en territorio.`)
  if (!Array.isArray(res.features)) throw new CanarioError(`${que}: la consulta de nombres ya no trae "features"`)
  const features = res.features as ReadonlyArray<{ readonly attributes?: Record<string, unknown> }>
  const filas = features.map(({ attributes = {} }) => Object.fromEntries(campos.map((c) => [c, texto(attributes[c])])))
  return consultas.map(() => filas)
}

/** La cláusula del territorio pedido en una capa. */
export async function filtroTerritorio(capa: Capa, territorio: string | undefined): Promise<ClausulaTerritorio> {
  const limpio = territorio?.trim()
  if (!limpio) return {}
  return filtrarTerritorio({ columnas: columnasDe(capa.campos), distintas: distintasDe(capa), sinColumna: (pedido) => sinDimension(pedido, capa.campos) }, limpio)
}

type Servicio = { readonly nombre: string; readonly tipo: string }
type ServicioJson = Campos<'name' | 'type'>
type CarpetaJson = Campos<'services' | 'folders'>

const SERVICIOS_SOPORTADOS = new Set(['FeatureServer', 'MapServer'])

export const tituloServicio = (nombre: string): string => (nombre.split('/').at(-1) ?? nombre).replaceAll('_', ' ')

function serviciosDeCarpeta(data: CarpetaJson, que: string): ReadonlyArray<Servicio> {
  if (!Array.isArray(data.services) || !Array.isArray(data.folders)) {
    throw new CanarioError(`${que}: el listado REST ya no trae "services" y "folders"`)
  }
  return (data.services as ReadonlyArray<ServicioJson>).flatMap((s) => {
    const nombre = texto(s.name)
    const tipo = texto(s.type)
    return nombre && tipo && SERVICIOS_SOPORTADOS.has(tipo) ? [{ nombre, tipo }] : []
  })
}

function agregarServicio(porNombre: Map<string, string>, nombre: string, tipo: string): void {
  if (!SERVICIOS_SOPORTADOS.has(tipo)) return
  if (!porNombre.has(nombre) || tipo === 'FeatureServer') porNombre.set(nombre, tipo)
}

function serviciosDeSitemap(xml: string, cfg: ConfigArcgis): ReadonlyArray<Servicio> {
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decodificarEntidades(m[1]!))
  if (!locs.length) throw new CanarioError(`${cfg.descriptor.nombre}: el sitemap REST no trajo ningún servicio`)
  const permitidas = new Set(cfg.carpetas)
  const porNombre = new Map<string, string>()
  const base = `${cfg.descriptor.portal}/`
  for (const loc of locs) {
    if (!loc.startsWith(base)) continue
    const partes = loc.slice(base.length).split('/')
    const tipo = partes.pop() ?? ''
    if (!permitidas.has(partes.length > 1 ? partes[0]! : '')) continue
    agregarServicio(porNombre, partes.join('/'), tipo)
  }
  return [...porNombre.entries()].map(([nombre, tipo]) => ({ nombre, tipo })).sort((a, b) => a.nombre.localeCompare(b.nombre))
}

async function listarServicios(cfg: ConfigArcgis): Promise<ReadonlyArray<Servicio>> {
  if (!cfg.sinSitemap) {
    const r = await pedir(`${cfg.descriptor.portal}?f=sitemap`, { accept: 'application/xml,text/xml', plazo: 30_000 })
    return serviciosDeSitemap(cuerpoOk(r, cfg.descriptor.nombre, 'pedir el sitemap REST'), cfg)
  }
  const porNombre = new Map<string, string>()
  for (const carpeta of cfg.carpetas) {
    const ruta = carpeta ? `${cfg.descriptor.portal}/${carpeta}?f=json` : `${cfg.descriptor.portal}?f=json`
    const data = await traerJson<CarpetaJson>(ruta, `${cfg.descriptor.nombre} (${carpeta || 'raíz'})`)
    for (const { nombre, tipo } of serviciosDeCarpeta(data, cfg.descriptor.nombre)) agregarServicio(porNombre, nombre, tipo)
  }
  return [...porNombre.entries()].map(([nombre, tipo]) => ({ nombre, tipo })).sort((a, b) => a.nombre.localeCompare(b.nombre))
}

const registroListado = ({ descriptor }: ConfigArcgis, { nombre, tipo }: Servicio): Registro => ({
  id: `${nombre}/${tipo}`,
  titulo: tituloServicio(nombre),
  datos: [['Carpeta', nombre.includes('/') ? nombre.split('/')[0] : undefined]],
  enlace: `${descriptor.portal}/${nombre}/${tipo}`,
})

const esLaPalabra = (palabra: string, termino: string): boolean =>
  [palabra, `${palabra}s`, `${palabra}es`].includes(termino) || [`${termino}s`, `${termino}es`].includes(palabra)

/** Los servicios cuyo nombre contiene todos los términos: primero los que los traen como palabra completa. O(servicios × términos). */
function porNombre(todos: ReadonlyArray<Servicio>, terminos: ReadonlyArray<string>): { readonly hallados: ReadonlyArray<Servicio>; readonly nota?: string } {
  if (!terminos.length) return { hallados: todos }
  const contienen = todos.filter((s) => terminos.every((t) => paraComparar(`${s.nombre} ${tituloServicio(s.nombre)}`).includes(raiz(t))))
  const completos = new Set(contienen.filter((s) => terminos.every((t) => palabrasDe(s.nombre).some((p) => esLaPalabra(p, t)))))
  const parciales = contienen.filter((s) => !completos.has(s))
  const aviso = parciales.length ? ` ${completos.size ? `${completos.size} traen las palabras completas y van primero; el resto son coincidencias parciales.` : 'Ningún nombre las trae como palabra completa: son coincidencias parciales.'}` : ''
  return { hallados: [...completos, ...parciales], nota: `Solo busca en el nombre del servicio, no en su descripción.${aviso}` }
}

export async function buscarArcgis(cfg: ConfigArcgis, filtro: FiltroDatos, tramo: Tramo): Promise<Pagina> {
  const { hallados, nota } = porNombre(await listarServicios(cfg), terminosDe(filtro).filter((t) => !cfg.propias?.includes(t)))
  return paginaDe(hallados.slice(tramo.desde), tramo.cuantos, (s) => registroListado(cfg, s), nota)
}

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

type Servidor = { readonly soloSiNombra?: RegExp } & Pick<ConfigArcgis, 'carpetas' | 'ejemploId' | 'sinSitemap' | 'propias'> & Pick<DescriptorFuente, 'clave' | 'nombre' | 'portal' | 'cobertura' | 'limitaciones'>

const SERVIDORES: ReadonlyArray<Servidor> = [
  {
    clave: 'ideam',
    nombre: 'IDEAM (ArcGIS REST)',
    portal: 'https://visualizador.ideam.gov.co/gisserver/rest/services',
    cobertura: 'Servicios ArcGIS REST públicos del IDEAM: clima, agua, ecosistemas, suelos, riesgo, SNIF (restauración) e indicadores (medido el 2026-12-25).',
    limitaciones: 'No incluye series crudas de estaciones detrás del bot-check de DHIME; las consultas devuelven atributos tabulares sin geometría y algunas capas antiguas pueden no admitir paginación.',
    carpetas: ['', 'Indicadores', 'SNIF'],
    ejemploId: 'Calidad_Agua/FeatureServer/0',
  },
  {
    clave: 'upra',
    nombre: 'UPRA (ArcGIS REST)',
    portal: 'https://sig.upra.gov.co/server/rest/services',
    cobertura: 'Servicios ArcGIS REST públicos de planificación rural agropecuaria: frontera agrícola, ordenamiento productivo, aptitud del suelo, mercado de tierras, cultivos y restricciones (medido el 2026-12-25).',
    limitaciones: 'Devuelve atributos tabulares sin geometría; la cobertura temporal y municipal depende de cada capa publicada por la UPRA y no se agregan ni suman áreas.',
    carpetas: ['ordenamiento_productivo', 'aptitud_uso_suelo', 'mercado_tierras_rurales', 'monitoreo_cultivos', 'restricciones_condicionantes', 'formalizacion_propiedad'],
    ejemploId: 'ordenamiento_productivo/frontera_agricola/MapServer/0',
  },
  {
    clave: 'igac',
    nombre: 'IGAC (ArcGIS REST)',
    portal: 'https://mapas2.igac.gov.co/server/rest/services',
    cobertura: 'Servicios ArcGIS REST públicos del IGAC: ordenamiento territorial (POT), agrología, límites y ambiente; de catastro solo direcciones territoriales (medido el 2026-12-25).',
    limitaciones: 'Devuelve atributos tabulares sin geometría; varios MapServer antiguos del portal responden «Pagination is not supported» y no admiten lectura paginada por filas.',
    carpetas: ['', 'ordenamiento', 'agrologia', 'catastro', 'limites', 'ambiente'],
    ejemploId: 'TablaCruceSecund/FeatureServer/0',
  },
  {
    clave: 'upme_geo',
    nombre: 'UPME (ArcGIS REST)',
    portal: 'https://geo.upme.gov.co/server/rest/services',
    cobertura: 'Servicios ArcGIS REST públicos de la UPME: cobertura eléctrica por municipio, transmisión, subestaciones, proyectos de generación, consumo sectorial, zonas no interconectadas, gas y recurso solar y eólico (medido el 2026-12-25).',
    limitaciones: 'Devuelve atributos tabulares sin geometría; no incluye las carpetas que piden clave, ni minería, biomasa o recurso hídrico. Las resoluciones de la UPME van en la herramienta norma.',
    carpetas: ['Capas_EnergiaElectrica', 'Capas_Demanda', 'Capas_ZonasNoInterconectadas', 'Capas_Hidrocarburos', 'Capas_FuenteEnergia_Solar', 'Capas_FuenteEnergia_Eolica'],
    ejemploId: 'Capas_EnergiaElectrica/indice_cobertura_energia_electrica_mpio/FeatureServer/0',
  },
  {
    clave: 'transmilenio',
    nombre: 'TransMilenio (ArcGIS REST)',
    portal: 'https://gis.transmilenio.gov.co/arcgis/rest/services',
    cobertura: 'Servicios ArcGIS REST públicos de TransMilenio en Bogotá: estaciones, rutas, trazados, conexiones, patios, paraderos zonales y cable (carpetas Troncal, Zonal y BRT; medido el 2026-12-25).',
    limitaciones: 'Devuelve atributos tabulares sin geometría; excluye carpetas de edición, capacitación, desarrollo y pruebas.',
    carpetas: ['Troncal', 'Zonal', 'BRT'],
    propias: ['transmilenio'],
    ejemploId: 'Troncal/consulta_conexiones_troncales/FeatureServer/0',
  },
  {
    clave: 'catastro_bogota',
    nombre: 'Catastro de Bogotá (ArcGIS REST)',
    portal: 'https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services',
    cobertura: 'Servicios ArcGIS REST públicos de Catastro Distrital de Bogotá (IDECA): catastro, movilidad (incluido Metro de Bogotá), ordenamiento territorial, desarrollo económico, educación, salud, social, espacio público, gestión pública, ambiente, emergencias y servicios públicos (medido el 2026-12-25).',
    limitaciones: 'Devuelve atributos tabulares sin geometría; sin nombres ni documentos de propietarios. El primer listado consulta 12 carpetas (~15 s en frío; luego sale de caché durante 1 h).',
    carpetas: ['catastro', 'movilidad', 'ordenamientoterritorial', 'desarrolloeconomico', 'educacion', 'salud', 'social', 'espaciopublico', 'gestionpublica', 'ambiente', 'emergencias', 'serviciospublicos'],
    sinSitemap: true,
    propias: ['bogota', 'distrital'],
    ejemploId: 'movilidad/metrobogota/MapServer/0',
    // Listar sus 12 carpetas a una por segundo llevaba la búsqueda general de 5 a 11 s (medido el 2026-12-25).
    soloSiNombra: /bogota|catastr/,
  },
]

// La UPME publica servicios con tildes en el nombre.
const ID_ARCGIS = /^[\p{L}\p{N}_][\p{L}\p{N}_/-]*\/(?:FeatureServer|MapServer)(?:\/\d+)?$/u

const esIdArcgis = (id: string): boolean => ID_ARCGIS.test(id) && !id.includes('..') && !id.includes('//')

const omisionDe = ({ clave, nombre }: DescriptorFuente, soloSiNombra: RegExp | undefined, { palabras, tema, fuente }: FiltroDatos): string | undefined =>
  !soloSiNombra || fuente || soloSiNombra.test(paraComparar(`${palabras ?? ''} ${tema ?? ''}`)) ? undefined : `${nombre}: no se consultó en la búsqueda general, porque su índice tarda; nombra Bogotá o repite con fuente="${clave}".`

/** Los portales ArcGIS REST públicos: búsqueda por servicio y consulta tabular paginada por capa. */
export const PORTALES_ARCGIS: ReadonlyArray<Portal<FiltroDatos, ConsultaDatos>> = SERVIDORES.map(({ carpetas, ejemploId, sinSitemap, propias, soloSiNombra, ...propios }) => {
  const descriptor: DescriptorFuente = { dominio: 'datos', capacidades: ['buscar', 'ficha'], ...propios }
  const cfg: ConfigArcgis = { descriptor, carpetas, ejemploId, sinSitemap, propias }
  return { descriptor, ejemploId, esId: esIdArcgis, noAplica: (filtro) => omisionDe(descriptor, soloSiNombra, filtro), buscar: (filtro, tramo) => buscarArcgis(cfg, filtro, tramo), leer: (id, extra) => leerArcgis(cfg, id, extra) }
})
