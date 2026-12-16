/**
 * La consulta Socrata que arma el adaptador: columnas fijas, filtros generados aquí y valores escapados.
 * El usuario nunca escribe SoQL: `$where`, `$select` y `$order` salen de este fichero, no de la llamada.
 */
import { baseDeNit, digitoDeVerificacion, dvEscrito, type FiltroIdentidad, type Nit } from '../../../nucleo/dominios/nit.ts'
import { sinVacias } from '../../../nucleo/parse/stopwords.ts'
import type { FiltroContratos } from '../tipos.ts'

// Vista canónica: «SECOP II - Contratos Electrónicos», 5.755.554 filas el 2026-12-15. `432e-zwh4` («SECOP II
// CONTRATACION ABIERTA», 54.743 filas) es un subconjunto: su contrato CO1.PCCNTR.4274569 está aquí y no al revés.
export const RECURSO = 'jbjy-vk9h'
export const HOST = 'www.datos.gov.co'
export const URL_RECURSO = `https://${HOST}/resource/${RECURSO}.json`
export const URL_CONJUNTO = `https://${HOST}/d/${RECURSO}`

/** Las columnas que se leen; ninguna trae cédulas, cuentas bancarias ni datos de representantes. */
export const COLUMNAS = [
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

// `nulls` al final: con DESC Socrata pone primero los contratos sin fecha de firma (medido el 2026-12-15).
const ORDEN = 'fecha_de_firma DESC NULL LAST, id_contrato'

/** Literal SoQL entre comillas simples. */
const literal = (texto: string): string => `'${texto.replace(/'/g, "''")}'`

const PALABRAS_POR_NOMBRE = 6
const LETRAS_MINIMAS = 3

/** Cada palabra significativa casa por separado, así el orden y las vacías del nombre escrito no cuentan. */
function palabrasDeNombre(nombre: string): ReadonlyArray<string> {
  const largas = nombre.toUpperCase().split(/[^\p{L}\p{N}]+/u).filter((p) => p.length >= LETRAS_MINIMAS)
  const palabras = sinVacias(largas)
  return palabras.length ? palabras.slice(0, PALABRAS_POR_NOMBRE) : [nombre.toUpperCase()]
}

// LIKE distingue tildes y el portal mezcla «GOBERNACIÓN» y «GOBERNACION»: vocales y N valen cualquier letra. Las
// consonantes que quedan bastan para casar palabras de 3 o más letras (medido el 2026-12-15).
const comodines = (palabra: string): string => palabra.replace(/[%_]/g, '').replace(/[AEIOUÁÉÍÓÚÜNÑ]/g, '_')

const contiene = (columna: string, nombre: string): string =>
  palabrasDeNombre(nombre)
    .map((p) => `upper(${columna}) like ${literal(`%${comodines(p)}%`)}`)
    .join(' AND ')

/** La base, la base con el DV calculado y, si el usuario escribió otro DV, también ese: SECOP guarda ambas formas. */
function formasDeNit(nit: Nit): ReadonlyArray<string> {
  const base = baseDeNit(nit)
  const escrito = dvEscrito(nit)
  const dvs = new Set([digitoDeVerificacion(base), ...(escrito === undefined ? [] : [escrito])])
  return [base, ...[...dvs].map((dv) => `${base}${dv}`)]
}

function clausulaEntidad(f: FiltroIdentidad): string {
  if (f.clase === 'nombre') return contiene('nombre_entidad', f.nombre)
  // `nit_entidad` es numérico en el recurso: los números van sin comillas (solo dígitos, ya validados).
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

/**
 * `$q` usa el índice de texto del portal, que no distingue tildes: con el nombre dentro, el LIKE corre sobre pocas filas.
 * Sin él, un LIKE recorre 5,7 millones de filas: 14–20 s y a veces más de 30 s (medido el 2026-12-15).
 */
function textoIndexado(f: FiltroContratos): string {
  const nombres = [f.entidad, f.contratista].flatMap((x) => (x?.clase === 'nombre' ? palabrasDeNombre(x.nombre) : []))
  return [f.palabras ?? '', ...nombres].join(' ').trim()
}

/** Pide `limite + 1` filas para saber si hay otra página sin contar el conjunto entero. */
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

// Dos filas: una basta para leer y la segunda delataría un identificador repetido.
export function urlDeFicha(id: string): string {
  const params = new URLSearchParams({ $select: COLUMNAS.join(','), $where: `id_contrato = ${literal(id)}`, $limit: '2' })
  return `${URL_RECURSO}?${params.toString()}`
}
