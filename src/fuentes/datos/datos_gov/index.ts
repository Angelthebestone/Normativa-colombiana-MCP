import { z } from 'zod'
import { escribirFilas, notaDeFilas, esPersonal, notaDeOmitidas } from '../celdas.ts'
import { type ColumnasTerritorio, filtrarTerritorio, type FuenteTerritorio, type RolTerritorio } from '../territorio.ts'
import type { ConsultaDatos, FiltroDatos } from '../filtros.ts'
import { Memoria } from '../../../nucleo/cache/memoria.ts'
import { type Dato, type Pagina, paginaDe, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import type { DescriptorFuente } from '../../../nucleo/dominios/tipos.ts'
import { diaDe } from '../../../nucleo/fecha.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma } from '../../../nucleo/parse/json.ts'
import { entreFechas, literal } from '../../../nucleo/parse/soql.ts'
import { paraComparar, textoONada } from '../../../nucleo/parse/texto.ts'
import { conjuntoDe, cuerpoSocrata, filasDe } from '../../../nucleo/socrata.ts'

export type Columna = {
  readonly fieldName: string
  readonly name: string
  readonly dataTypeName: string
}

export type EsquemaDataset = {
  readonly columnas: ReadonlyArray<Columna>
  readonly fecha?: Columna
  readonly anioNumerico?: Columna
  readonly unidad?: Columna
  readonly territorio: Readonly<Partial<Record<RolTerritorio, Columna>>>
}

const FECHAS_SOCRATA: ReadonlySet<string> = new Set(['calendar_date', 'floating_timestamp'])
const PRIORIDAD_FECHA: ReadonlyArray<string> = [
  'fecha', 'vigenciadesde', 'fecha_de_firma', 'fecha_corte', 'fecha_registro', 'fecha_publicacion', 'fecha_muestra', 'periodo',
]
const NOMBRES_ANIO: ReadonlySet<string> = new Set(['ano', 'anio', 'anno', 'year', 'vigencia'])
const NOMBRES_UNIDAD: ReadonlySet<string> = new Set(['unidad', 'unidades', 'moneda', 'divisa', 'unidad_medida', 'unidad_de_medida'])

const TABLA_TERRITORIO: Readonly<Record<RolTerritorio, ReadonlySet<string>>> = {
  codMpio: new Set(['cod_mpio', 'codigo_municipio', 'codigo_mpio', 'c_digo_municipio', 'cod_mun', 'cod_muni', 'cod_municipio', 'codigo_divipola', 'divipola', 'divipola_municipio', 'cod_divipola', 'cod_dane_municipio', 'cod_dane_mpio', 'codigo_dane_municipio', 'codigo_dane', 'cod_dane', 'cod_mpio_dane']),
  nomMpio: new Set(['nom_mpio', 'nombre_municipio', 'municipio', 'ciudad', 'mpio', 'municipio_nombre', 'nom_mun', 'nombre_ciudad', 'nombre_del_municipio', 'municipio_domicilio']),
  codDpto: new Set(['cod_dpto', 'cod_depto', 'codigo_departamento', 'codigo_depto', 'c_digo_departamento', 'codigo_dpto', 'cod_dane_departamento', 'cod_dane_dpto', 'divipola_departamento', 'cod_dep']),
  nomDpto: new Set(['dpto', 'depto', 'departamento', 'nombre_departamento', 'nom_dpto', 'nom_depto', 'departamento_nombre', 'nombre_del_departamento', 'departamento_domicilio']),
}

const tipoAdmitido = (rol: RolTerritorio, tipo: string): boolean =>
  rol === 'codMpio' || rol === 'codDpto' ? tipo === 'text' || tipo === 'number' : tipo === 'text'

function columnaFecha(columnas: ReadonlyArray<Columna>): Columna | undefined {
  const fechas = columnas.filter((c) => FECHAS_SOCRATA.has(c.dataTypeName))
  return PRIORIDAD_FECHA.map((nombre) => fechas.find((c) => c.fieldName.toLowerCase() === nombre)).find(Boolean) ?? fechas[0]
}

const ROLES = Object.keys(TABLA_TERRITORIO) as ReadonlyArray<RolTerritorio>

function columnasTerritorio(columnas: ReadonlyArray<Columna>): Partial<Record<RolTerritorio, Columna>> {
  const de = (rol: RolTerritorio): Columna | undefined => columnas.find((c) => TABLA_TERRITORIO[rol].has(c.fieldName.toLowerCase()) && tipoAdmitido(rol, c.dataTypeName))
  return Object.fromEntries(ROLES.flatMap((rol) => (de(rol) ? [[rol, de(rol)]] : [])))
}

export function analizarEsquema(columnas: ReadonlyArray<Columna>): EsquemaDataset {
  const fecha = columnaFecha(columnas)
  const anioNumerico = columnas.find((c) => c.dataTypeName === 'number' && NOMBRES_ANIO.has(c.fieldName.toLowerCase()))
  const unidad = columnas.find((c) => NOMBRES_UNIDAD.has(c.fieldName.toLowerCase()))
  return { columnas, fecha, anioNumerico, unidad, territorio: columnasTerritorio(columnas) }
}

export const tieneTerritorio = (e: EsquemaDataset): boolean => Object.keys(e.territorio).length > 0

export function describirFiltros(e: EsquemaDataset): string {
  const si: string[] = []
  const no: string[] = []
  if (e.fecha) si.push(`desde/hasta (${e.fecha.fieldName}, ${e.fecha.dataTypeName})`)
  else no.push(e.anioNumerico ? `desde/hasta (solo publica año numérico «${e.anioNumerico.fieldName}», no fecha AAAA-MM-DD)` : 'desde/hasta (sin columna calendar_date/floating_timestamp)')
  const colsTerr = Object.values(e.territorio).map((c) => c.fieldName)
  if (colsTerr.length) si.push(`territorio (${colsTerr.join(', ')})`)
  else no.push('territorio (sin columnas territoriales reconocidas)')
  return [...(si.length ? [`admite ${si.join('; ')}`] : []), ...(no.length ? [`no admite ${no.join(' ni ')}`] : [])].join('; ')
}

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

const columnasDe = ({ territorio }: EsquemaDataset): ColumnasTerritorio =>
  Object.fromEntries(Object.entries(territorio).map(([rol, c]) => [rol, { campo: c.fieldName, numerica: c.dataTypeName === 'number' }]))

// Una consulta por nivel: juntarlas con OR tardó hasta 40 s en SECOP II, contra un plazo de 60 (medido el 2026-12-25).
const distintasDe = (id: string): FuenteTerritorio['distintas'] => (consultas) =>
  Promise.all(
    consultas.map(({ campos, donde }) => {
      const select = campos.join(',')
      // Con el límite en 11, «narino» no veía el resto de municipios homónimos (medido el 2026-12-24).
      return filasDe(id, { $select: select, $where: donde, $group: select, $limit: '500' }, `datos.gov.co (territorio en ${id})`)
    }),
  )

/** La cláusula SoQL del territorio pedido, por código DANE o por nombre sin ambigüedad. */
export function resolverTerritorio(id: string, esquema: EsquemaDataset, valor: string): Promise<{ readonly clausula: string; readonly nota?: string }> {
  const sinColumna: FuenteTerritorio['sinColumna'] = (pedido, clase) =>
    new ArgumentoInvalidoError(`El dataset ${id} no publica columna de ${clase} territorial para «${pedido}». Este dataset ${describirFiltros(esquema)}.`)
  return filtrarTerritorio({ columnas: columnasDe(esquema), distintas: distintasDe(id), sinColumna }, valor)
}

const QUE = 'datos.gov.co'
const EJEMPLO_ID = 'gdxc-w37w'

const DESCRIPTOR: DescriptorFuente = {
  clave: 'datos_gov',
  nombre: 'datos.gov.co',
  dominio: 'datos',
  portal: PORTAL_DATOS_GOV,
  cobertura: 'Datasets tabulares públicos de datos.gov.co: estadísticas, territorio, ambiente, economía y más. Cada dataset es de su proveedor.',
  limitaciones: 'Sin mapas, historias, enlaces ni SoQL libre. Filtra fechas solo por columnas de tipo fecha (no texto ni año numérico) y territorio por columnas conocidas. Omite columnas con datos personales.',
  capacidades: ['buscar', 'leer', 'ficha'],
}

async function resolverCategoria(tema: string): Promise<string | undefined> {
  const r = await pedir(URL_CATEGORIAS, { accept: 'application/json' })
  const datos = jsonConForma(CategoriasSchema, cuerpoSocrata(r, `${QUE} (categorías)`), `${QUE} (categorías)`)
  const delTema = datos.results.filter((c) => paraComparar(c.domain_category) === paraComparar(tema))
  return delTema.sort((a, b) => b.count - a.count)[0]?.domain_category
}

async function buscar(filtro: FiltroDatos, tramo: Tramo): Promise<Pagina> {
  const categoria = filtro.tema ? await resolverCategoria(filtro.tema) : undefined
  const inicio = tramo.desde - (tramo.desde % VENTANA_CATALOGO)
  const r = await pedir(urlCatalogo(filtro, inicio, categoria), { accept: 'application/json' })
  const datos = jsonConForma(CatalogoSchema, cuerpoSocrata(r, `${QUE} (catálogo)`), `${QUE} (catálogo)`)
  const tabulares = datos.results.filter((item) => item.resource.type === 'dataset').slice(tramo.desde - inicio)
  const sinCategoria = filtro.tema && !categoria ? `No hay categoría oficial «${filtro.tema}»; se buscó como palabras. ` : ''
  const atribucion = tabulares.length ? 'datos.gov.co solo aloja: cada cifra es del proveedor de su dataset.' : ''
  return paginaDe(tabulares, tramo.cuantos, registroDeCatalogo, `${sinCategoria}${atribucion}`.trim() || undefined)
}

function exigirFiltrosAdmitidos(id: string, esquema: EsquemaDataset, c: ConsultaDatos): void {
  const faltan = [(c.desde || c.hasta) && !esquema.fecha && 'desde/hasta', c.territorio && !tieneTerritorio(esquema) && 'territorio'].filter(Boolean)
  if (faltan.length) throw new ArgumentoInvalidoError(`El dataset ${id} no admite ${faltan.join(' ni ')}. Este dataset ${describirFiltros(esquema)}.`)
}

function datosFicha(c: Conjunto, esquema: EsquemaDataset, conFilas: boolean): ReadonlyArray<Dato> {
  const unidades = esquema.unidad ? `ver columna «${esquema.unidad.name}»` : undefined
  // Las columnas ya se leen en cada fila y el total no siempre consta: ninguno se declara como dato que falta.
  const opcionales: ReadonlyArray<Dato> = [
    ...(c.total ? [['Total de filas', `${c.total} (según metadatos del portal)`] as const] : []),
    ...(conFilas ? [] : [['Columnas', esquema.columnas.map((x) => `${x.name} (${x.dataTypeName})`).join(', ')] as const]),
  ]
  return [...c.datos, ['Unidades', unidades], ['Actualización', c.actualizado], ['Filtros admitidos', describirFiltros(esquema)], ...opcionales]
}

function filtroTexto(id: string, esquema: EsquemaDataset, omitidas: ReadonlyArray<string>, palabras: string | undefined): { readonly q?: string; readonly clausula?: string; readonly nota?: string } {
  const limpio = palabras?.trim()
  if (!limpio) return {}
  // Sin columnas personales omitidas el índice nativo `$q` responde en < 1 s; con ellas no se usa para no cotejar valores ocultos.
  if (!omitidas.length) return { q: limpio, nota: `Filtro de texto: «${limpio}».` }
  const textos = esquema.columnas.filter((c) => c.dataTypeName === 'text').map((c) => `coalesce(${c.fieldName}, '')`)
  if (!textos.length) throw new ArgumentoInvalidoError(`El dataset ${id} no publica columnas de texto no personales para filtrar «${limpio}».`)
  const expresion = textos.join(" || ' ' || ")
  const terminos = limpio.split(/\s+/).map((t) => t.replace(/[\\%_]/g, '\\$&').toUpperCase())
  const clausula = terminos.map((t) => `upper(${expresion}) like ${literal(`%${t}%`)}`).join(' AND ')
  return { clausula, nota: `Filtro de texto: «${limpio}» (solo sobre columnas de texto no personales).` }
}

async function leer(id: string, consulta: ConsultaDatos): Promise<Registro | undefined> {
  const conjunto = await abrirConjunto(id)
  if (!conjunto) return undefined
  const { columnas, omitidas } = conjunto
  const esquema = analizarEsquema(columnas)
  exigirFiltrosAdmitidos(id, esquema, consulta)
  const terr = consulta.territorio ? await resolverTerritorio(id, esquema, consulta.territorio) : undefined
  const texto = filtroTexto(id, esquema, omitidas, consulta.palabras)
  const where = [terr?.clausula, texto.clausula].filter(Boolean).join(' AND ') || undefined
  const select = omitidas.length ? columnas : undefined
  const crudas = await filasDe(id, consultaDeFilas(esquema, { consulta, where, q: texto.q, select }), `${QUE} (filas ${id})`)
  const filas = crudas.slice(0, consulta.tramo.cuantos)
  const orden = masReciente(esquema, consulta) ? `Orden: ${esquema.fecha?.name}, de la más reciente a la más antigua; las filas sin esa fecha salen primero.` : undefined
  const celdas = (f: Readonly<Record<string, unknown>>) => esquema.columnas.map((c) => [c.name, f[c.fieldName]] as const)
  return {
    id: conjunto.id,
    titulo: conjunto.titulo,
    datos: [...datosFicha(conjunto, esquema, filas.length > 0), ...escribirFilas(filas, consulta.tramo, celdas)],
    enlace: `${PORTAL_DATOS_GOV}/d/${conjunto.id}`,
    notas: [notaDeFilas(filas.length, consulta.tramo, crudas.length > filas.length), terr?.nota, texto.nota, orden, notaDeOmitidas(omitidas)].filter((n): n is string => Boolean(n)),
  }
}

export const DATOS_GOV: Portal<FiltroDatos, ConsultaDatos> = {
  descriptor: DESCRIPTOR,
  ejemploId: EJEMPLO_ID,
  esId: (id) => ID_SOCRATA.test(id),
  buscar,
  leer,
}
