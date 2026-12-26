import { z } from 'zod'
import type { Dato, Pagina, Portal, Registro, Tramo } from '../../../nucleo/dominios/portal.ts'
import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { sinDatosPersonales } from '../../../nucleo/parse/cedulas.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma } from '../../../nucleo/parse/json.ts'
import { textoONada } from '../../../nucleo/parse/texto.ts'
import { escribirFilas, notaDeFilas, recortar, sinEtiquetas } from '../celdas.ts'
import { exigirNombreDeTerritorio, exigirSinFiltros } from '../filtros.ts'
import { esPersonal, notaDeOmitidas } from '../personales.ts'
import type { ConsultaDatos, FiltroDatos } from '../tipos.ts'

const PORTAL = 'https://datosabiertos.bogota.gov.co'
const API = `${PORTAL}/api/3/action`
const QUE = 'Datos Abiertos Bogotá (CKAN)'
const MAX_DESCRIPCION = 320
const MAX_RECURSOS = 8
const JSON_ACEPTADO = { accept: 'application/json', plazo: 30_000 }
const ID_CKAN = /^[a-z0-9][a-z0-9_-]{1,120}$/i
const CAMPOS_INTERNOS = new Set(['_id', 'rank'])

const TEXTO = z.string().nullish()
const RECURSO = z.object({
  id: z.string(),
  name: TEXTO,
  format: TEXTO,
  datastore_active: z.boolean().nullish(),
  url: TEXTO,
})
type Recurso = z.output<typeof RECURSO>
const PAQUETE = z.object({
  id: z.string(),
  name: z.string(),
  title: z.string(),
  notes: TEXTO,
  dis_organization: TEXTO,
  organization: z.object({ title: TEXTO }).nullish(),
  groups: z.array(z.object({ title: TEXTO, name: TEXTO })).nullish(),
  metadata_modified: TEXTO,
  resources: z.array(RECURSO).nullish(),
})
type Paquete = z.output<typeof PAQUETE>
const BUSQUEDA = z.object({ success: z.boolean(), result: z.object({ count: z.number(), results: z.array(PAQUETE) }) })
const DETALLE = z.object({ success: z.boolean(), result: PAQUETE })
const DATASTORE = z.object({
  success: z.boolean(),
  result: z.object({
    total: z.number().optional(),
    fields: z.array(z.object({ id: z.string() })),
    records: z.array(z.record(z.unknown())),
  }),
})

const enlacePaquete = (name: string): string => `${PORTAL}/dataset/${encodeURIComponent(name)}`

const entidadDe = (p: Paquete): string | undefined => textoONada(p.dis_organization) ?? textoONada(p.organization?.title)

const resumenRecursos = (recursos: ReadonlyArray<Recurso>): string => {
  const formatos = [...new Set(recursos.map((r) => textoONada(r.format)?.toUpperCase()).filter((f): f is string => Boolean(f)))]
  const conTabla = recursos.filter((r) => r.datastore_active === true).length
  const partes = [`${recursos.length} recurso(s)`, formatos.length ? formatos.slice(0, 5).join(', ') : '', conTabla ? `${conTabla} con tabla consultable` : ''].filter(Boolean)
  return partes.join(' · ')
}

function registroDeBusqueda(p: Paquete): Registro {
  const recursos = p.resources ?? []
  const temas = (p.groups ?? []).map((g) => textoONada(g.title) ?? textoONada(g.name)).filter(Boolean).join(', ') || undefined
  const notas = sinEtiquetas(p.notes)
  return {
    id: p.name,
    titulo: p.title,
    datos: [
      ['Entidad', entidadDe(p)],
      ['Temas', temas],
      ['Recursos', recursos.length ? resumenRecursos(recursos) : undefined],
      ['Actualización', textoONada(p.metadata_modified)?.slice(0, 10)],
      ['Descripción', recortar(notas && sinDatosPersonales(notas), MAX_DESCRIPCION)],
    ],
    enlace: enlacePaquete(p.name),
  }
}

async function buscar(filtro: FiltroDatos, { desde, cuantos }: Tramo): Promise<Pagina> {
  const consulta = [filtro.palabras, filtro.tema].filter((v): v is string => Boolean(v?.trim())).join(' ')
  const params = new URLSearchParams({ rows: String(cuantos), start: String(desde) })
  if (consulta) params.set('q', consulta)
  const r = await pedir(`${API}/package_search?${params.toString()}`, JSON_ACEPTADO)
  const data = jsonConForma(BUSQUEDA, cuerpoOk(r, QUE, 'buscar en el catálogo'), QUE)
  if (!data.success) throw new CanarioError(`${QUE}: package_search devolvió success=false`)
  const registros = data.result.results.map(registroDeBusqueda)
  const nota = filtro.tema ? 'El catálogo de Bogotá no filtra por tema aquí: «tema» se buscó como palabras.' : undefined
  return { registros, hayMas: desde + registros.length < data.result.count, nota }
}

function listaRecursos(recursos: ReadonlyArray<Recurso>): ReadonlyArray<Dato> {
  const visibles = recursos.slice(0, MAX_RECURSOS).map((r, i): Dato => {
    const tipo = textoONada(r.format) ?? 'sin formato'
    const tabla = r.datastore_active ? ' [tabla consultable]' : ''
    const nombre = textoONada(r.name) ?? `Recurso ${i + 1}`
    return [`Recurso ${i + 1}`, `${nombre} (${tipo})${tabla}`]
  })
  const sobran = recursos.length - visibles.length
  return sobran > 0 ? [...visibles, ['Otros recursos', `${sobran} más en el enlace oficial`]] : visibles
}

async function leerConDataStore(p: Paquete, recurso: Recurso, extra: ConsultaDatos): Promise<Registro> {
  if (extra.desde || extra.hasta) {
    throw new ArgumentoInvalidoError('El DataStore de CKAN de Bogotá no admite filtro genérico por rango «desde»/«hasta». Consulta sin fechas para ver las filas.')
  }
  exigirNombreDeTerritorio(extra.territorio, 'El DataStore de CKAN de Bogotá')
  const params = new URLSearchParams({ resource_id: recurso.id, limit: String(extra.tramo.cuantos + 1), offset: String(extra.tramo.desde) })
  const texto = [extra.territorio, extra.palabras].filter(Boolean).join(' ')
  if (texto) params.set('q', texto)
  const r = await pedir(`${API}/datastore_search?${params.toString()}`, JSON_ACEPTADO)
  const data = jsonConForma(DATASTORE, cuerpoOk(r, QUE, `consultar el recurso ${recurso.id}`), QUE)
  if (!data.success) throw new CanarioError(`${QUE}: datastore_search devolvió success=false`)
  const todos = data.result.fields.map((f) => f.id).filter((c) => !CAMPOS_INTERNOS.has(c))
  const visibles = todos.filter((c) => !esPersonal(c))
  const omitidas = todos.filter((c) => esPersonal(c))
  // La búsqueda mira toda la fila: con columnas personales confirmaría una cédula o un nombre que no se muestra.
  if (texto && omitidas.length) throw new ArgumentoInvalidoError('Este recurso trae columnas con datos personales y su búsqueda de texto también miraría en ellas: consulta sin territorio ni palabras.')
  const filas = data.result.records.slice(0, extra.tramo.cuantos)
  const hayMas = data.result.records.length > extra.tramo.cuantos
  const notas = [
    notaDeFilas(filas.length, extra.tramo, hayMas),
    ...(data.result.total !== undefined ? [`Total reportado por el DataStore: ${data.result.total} fila(s).`] : []),
    ...(texto ? [`«${texto}» se buscó como texto libre en todas las columnas del DataStore: es una coincidencia aproximada.`] : []),
    notaDeOmitidas(omitidas),
  ].filter((n): n is string => Boolean(n))
  const base = registroDeBusqueda(p)
  return {
    ...base,
    datos: [
      ...base.datos,
      ['Recurso consultado', `${textoONada(recurso.name) ?? recurso.id} (${textoONada(recurso.format) ?? 'tabla'})`],
      ['Filtros admitidos', 'texto libre con palabras o territorio (aproximado en toda la fila); no admite desde/hasta'],
      ...escribirFilas(filas, extra.tramo, (f) => visibles.map((c) => [c, f[c]] as const)),
    ],
    notas,
  }
}

async function leer(id: string, extra: ConsultaDatos): Promise<Registro | undefined> {
  const r = await pedir(`${API}/package_show?id=${encodeURIComponent(id)}`, JSON_ACEPTADO)
  if (r.status === 404) return undefined
  const data = jsonConForma(DETALLE, cuerpoOk(r, QUE, `leer el conjunto ${id}`), QUE)
  if (!data.success) throw new CanarioError(`${QUE}: package_show devolvió success=false`)
  const p = data.result
  const recursos = p.resources ?? []
  const activo = recursos.find((x) => x.datastore_active === true)
  if (activo) return leerConDataStore(p, activo, extra)
  exigirSinFiltros(extra, (puestos) => `Este conjunto de Datos Abiertos Bogotá no tiene tabla consultable en el DataStore: no admite ${puestos}. Si publica un servicio Esri REST, búscalo en catastro_bogota o transmilenio.`)
  const base = registroDeBusqueda(p)
  return {
    ...base,
    datos: [...base.datos, ...listaRecursos(recursos)],
    notas: ['Este conjunto no tiene tabla consultable en el DataStore de CKAN: solo se muestra la ficha y sus recursos. Los servicios Esri REST de Bogotá también se consultan en catastro_bogota y transmilenio.'],
  }
}

export const CKAN_BOGOTA: Portal<FiltroDatos, ConsultaDatos> = {
  descriptor: {
    clave: 'ckan_bogota',
    dominio: 'datos',
    nombre: 'Datos Abiertos Bogotá (CKAN)',
    portal: PORTAL,
    cobertura: 'Catálogo distrital de Bogotá (1.710 conjuntos medidos el 2026-12-25): movilidad, Metro, TransMilenio, catastro, ambiente, salud, educación y seguridad. Lee filas cuando el recurso tiene DataStore activo.',
    limitaciones: 'Muchos conjuntos solo publican enlaces a archivos o servicios Esri REST sin DataStore activo. No admite filtro genérico por rango de fechas; «territorio» busca texto libre en toda la fila.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: 'estaciones-troncales-de-transmilenio',
  esId: (id) => ID_CKAN.test(id),
  buscar,
  leer,
}
