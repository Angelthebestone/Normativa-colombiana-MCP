import { baseDeNit, digitoDeVerificacion, dvEscrito, type FiltroIdentidad, type Nit } from '../../../nucleo/dominios/nit.ts'
import { quitarStopwords } from '../../../nucleo/parse/stopwords.ts'
import type { FiltroContratos } from '../tipos.ts'

export const RECURSO = 'jbjy-vk9h'
const HOST = 'www.datos.gov.co'
const URL_RECURSO = `https://${HOST}/resource/${RECURSO}.json`
export const URL_CONJUNTO = `https://${HOST}/d/${RECURSO}`

const COLUMNAS = [
  'id_contrato',
  'nombre_entidad',
  'nit_entidad',
  'referencia_del_contrato',
  'proveedor_adjudicado',
  'tipodocproveedor',
  'documento_proveedor',
  'objeto_del_contrato',
  'tipo_de_contrato',
  'modalidad_de_contratacion',
  'fecha_de_firma',
  'fecha_de_inicio_del_contrato',
  'fecha_de_fin_del_contrato',
  'valor_del_contrato',
  'estado_contrato',
  'departamento',
  'ciudad',
  'proceso_de_compra',
  'urlproceso',
  'ultima_actualizacion',
] as const

const ORDEN = 'fecha_de_firma DESC NULL LAST, id_contrato'

const literal = (texto: string): string => `'${texto.replace(/'/g, "''")}'`

const PALABRAS_POR_NOMBRE = 6
const LETRAS_MINIMAS = 2
const LETRAS_COMODIN = 3
const SIGLA_CON_PUNTOS = /(?<![\p{L}\p{N}])((?:\p{L}\.)+\p{L})(?![\p{L}\p{N}])/gu

function palabrasDeNombre(nombre: string): ReadonlyArray<string> {
  const siglas = new Set<string>()
  const normalizado = nombre.toUpperCase().replace(SIGLA_CON_PUNTOS, (sigla) => {
    const unida = sigla.replace(/\./g, '')
    siglas.add(unida)
    return unida
  })
  const candidatas = normalizado.split(/[^\p{L}\p{N}]+/u).filter((p) => p.length >= LETRAS_MINIMAS)
  const vacias = new Set(quitarStopwords(candidatas.join(' ')).descartadas)
  const utiles = candidatas.filter((p) => siglas.has(p) || !vacias.has(p))
  const palabras = utiles.length ? utiles : candidatas
  return palabras.length ? palabras.slice(0, PALABRAS_POR_NOMBRE) : [nombre.toUpperCase()]
}

const patronLike = (palabra: string): string => {
  const limpia = palabra.replace(/[%_]/g, '')
  return limpia.length >= LETRAS_COMODIN ? limpia.replace(/[AEIOUÁÉÍÓÚÜNÑ]/g, '_') : limpia
}

const contiene = (columna: string, nombre: string): string =>
  palabrasDeNombre(nombre)
    .map((p) => `upper(${columna}) like ${literal(`%${patronLike(p)}%`)}`)
    .join(' AND ')

function formasDeNit(nit: Nit): ReadonlyArray<string> {
  const base = baseDeNit(nit)
  const escrito = dvEscrito(nit)
  const dvs = new Set([digitoDeVerificacion(base), ...(escrito === undefined ? [] : [escrito])])
  return [base, ...[...dvs].map((dv) => `${base}${dv}`)]
}

function clausulaEntidad(f: FiltroIdentidad): string {
  if (f.clase === 'nombre') return contiene('nombre_entidad', f.nombre)
  return `nit_entidad in (${formasDeNit(f.nit).join(', ')})`
}

function clausulaContratista(f: FiltroIdentidad): string {
  if (f.clase === 'nombre') return contiene('proveedor_adjudicado', f.nombre)
  const formas = formasDeNit(f.nit)
  const conGuion = dvEscrito(f.nit) === undefined ? [] : [`${baseDeNit(f.nit)}-${dvEscrito(f.nit)}`]
  return `documento_proveedor in (${[...formas, ...conGuion].map(literal).join(', ')})`
}

function clausulas(f: FiltroContratos): string[] {
  return [
    ...(f.entidad ? [clausulaEntidad(f.entidad)] : []),
    ...(f.contratista ? [clausulaContratista(f.contratista)] : []),
    ...(f.desde ? [`fecha_de_firma >= ${literal(`${f.desde}T00:00:00`)}`] : []),
    ...(f.hasta ? [`fecha_de_firma <= ${literal(`${f.hasta}T23:59:59.999`)}`] : []),
  ]
}

function textoIndexado(f: FiltroContratos): string {
  const nombres = [f.entidad, f.contratista].flatMap((x) => (x?.clase === 'nombre' ? palabrasDeNombre(x.nombre) : []))
  return [f.palabras ?? '', ...nombres].join(' ').trim()
}

export function urlDeBusqueda(f: FiltroContratos): string {
  const params = new URLSearchParams({
    $select: COLUMNAS.join(','),
    $order: ORDEN,
    $limit: String(f.limite + 1),
    $offset: String((f.pagina - 1) * f.limite),
  })
  const donde = clausulas(f)
  if (donde.length) params.set('$where', donde.join(' AND '))
  const texto = textoIndexado(f)
  if (texto) params.set('$q', texto)
  return `${URL_RECURSO}?${params.toString()}`
}

export function urlDeFicha(id: string): string {
  const params = new URLSearchParams({ $select: COLUMNAS.join(','), $where: `id_contrato = ${literal(id)}`, $limit: '2' })
  return `${URL_RECURSO}?${params.toString()}`
}
