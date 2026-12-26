import type { RolTerritorio } from '../territorio.ts'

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
