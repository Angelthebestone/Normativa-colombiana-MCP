import { normalizarTipo, type TipoProvidencia } from '../../fuentes/jurisprudencia/corte/index.ts'
import {
  ANIO_MAXIMO,
  ANIO_MINIMO,
  PROCESO_COMPETENCIA_DESLEAL,
  PROCESO_COMPETENCIA_Y_PROPIEDAD,
  PROCESO_CONSUMIDOR,
  PROCESO_PROPIEDAD_INDUSTRIAL,
  type TipoProceso,
} from '../../fuentes/jurisprudencia/sic/index.ts'
import { esFechaIso } from '../../nucleo/fecha.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { notasDe } from '../../nucleo/respuesta/compacta.ts'
import { avisoExactoSinBuscar, CARACTERES_POR_DEFECTO } from '../../nucleo/respuesta/lectura.ts'
import type { Crudo } from './esquema.ts'
import type { Corte, ParamsLectura, SeccionLectura } from './pedido.ts'

export const CLAVES_PROCESO = ['consumidor', 'competencia_desleal', 'propiedad_industrial', 'competencia_y_propiedad'] as const

export type ClaveProceso = (typeof CLAVES_PROCESO)[number]

// Los cuatro literales del índice con el nombre corto que escribe el agente; el literal es de la fuente.
export const PROCESO: Record<ClaveProceso, TipoProceso> = {
  consumidor: PROCESO_CONSUMIDOR,
  competencia_desleal: PROCESO_COMPETENCIA_DESLEAL,
  propiedad_industrial: PROCESO_PROPIEDAD_INDUSTRIAL,
  competencia_y_propiedad: PROCESO_COMPETENCIA_Y_PROPIEDAD,
}

const NOMBRE_CORTE: Record<Corte, string> = {
  constitucional: 'la Corte Constitucional',
  suprema: 'la Corte Suprema',
  consejo_estado: 'el Consejo de Estado',
  sic: 'la SIC',
}

const CAMPOS: ReadonlyArray<keyof Crudo> = [
  'corte',
  'tipo',
  'numero',
  'anio',
  'ruta',
  'sala',
  'radicado',
  'id',
  'expediente',
  'palabras',
  'tema',
  'tipo_proceso',
  'magistrado',
  'exacto',
  'seccion',
  'buscar',
  'desde',
  'hasta',
  'pagina',
  'limite',
  'limite_caracteres',
  'notas',
  'cabecera',
]

/** Los campos que el llamante puso y que este modo no admite. */
export function sobrantes(r: Crudo, permitidos: ReadonlyArray<keyof Crudo>): (keyof Crudo)[] {
  return CAMPOS.filter((k) => r[k] !== undefined && !permitidos.includes(k))
}

export function puestos(r: Crudo, claves: ReadonlyArray<keyof Crudo>): (keyof Crudo)[] {
  return claves.filter((k) => r[k] !== undefined)
}

export function noAplica(campos: ReadonlyArray<string>, modo: string, corte: Corte, alternativa: string): never {
  throw new ArgumentoInvalidoError(
    `«${campos.join('», «')}» no ${campos.length === 1 ? 'aplica' : 'aplican'} a ${modo} con ` +
      `corte="${corte}". ${alternativa}`,
  )
}

/** Los tipos de la Constitucional, uno o varios separados por comas, con los nombres que acepta la relatoría. */
export function tiposDe(valor: string): TipoProvidencia[] {
  const partes = valor
    .split(/[,\s]+/)
    .map((p) => p.trim())
    .filter(Boolean)
  const tipos: TipoProvidencia[] = []
  for (const parte of partes) {
    const normal = normalizarTipo(parte)
    if (normal !== 'C' && normal !== 'T' && normal !== 'SU' && normal !== 'A') {
      throw new ArgumentoInvalidoError(
        `«tipo» no reconoce «${parte}». En la Constitucional usa C, T, SU o A, o sus nombres (tutela, ` +
          'constitucionalidad, unificacion, auto).',
      )
    }
    if (!tipos.includes(normal)) tipos.push(normal)
  }
  if (!tipos.length) {
    throw new ArgumentoInvalidoError(
      '«tipo» necesita al menos un tipo de la Constitucional: C, T, SU o A (o tutela, constitucionalidad, ' +
        'unificacion, auto).',
    )
  }
  return tipos
}

export function numeroDeSentencia(valor: string): string {
  const numero = valor.trim()
  if (!/^\d{1,4}$/.test(numero)) {
    throw new ArgumentoInvalidoError(
      `«numero» de una sentencia es solo el número («337», «099»): recibí «${valor}». La cita completa se pide ` +
        'con tipo, numero y anio: tipo="C", numero="337", anio="2011".',
    )
  }
  return numero.padStart(3, '0')
}

export function anioDe(valor: string, campo: string): string {
  const anio = valor.trim()
  if (!/^\d{4}$/.test(anio)) {
    throw new ArgumentoInvalidoError(`«${campo}» va como año de cuatro dígitos (por ejemplo 2015): recibí «${valor}».`)
  }
  return anio
}

// Un año suelto es el rango del año entero: «desde=2018» es 2018-01-01 y «hasta=2021», 2021-12-31.
function fechaDe(valor: string, campo: 'desde' | 'hasta'): string {
  const fecha = valor.trim()
  if (/^\d{4}$/.test(fecha)) return `${fecha}-${campo === 'desde' ? '01-01' : '12-31'}`
  if (!esFechaIso(fecha)) {
    throw new ArgumentoInvalidoError(
      `«${campo}» va como fecha AAAA-MM-DD que exista o año AAAA (por ejemplo 2024-01-31 o 2024): recibí «${valor}».`,
    )
  }
  return fecha
}

export function ventanaDeFechas(desde: string | undefined, hasta: string | undefined): {
  readonly desde?: string | undefined
  readonly hasta?: string | undefined
} {
  const d = desde === undefined ? undefined : fechaDe(desde, 'desde')
  const h = hasta === undefined ? undefined : fechaDe(hasta, 'hasta')
  if (d !== undefined && h !== undefined && d > h) {
    throw new ArgumentoInvalidoError(`El rango de fechas está invertido: desde ${d} es posterior a hasta ${h}.`)
  }
  return { ...(d === undefined ? {} : { desde: d }), ...(h === undefined ? {} : { hasta: h }) }
}

export function aniosDe(desde: string | undefined, hasta: string | undefined): {
  readonly desde?: number | undefined
  readonly hasta?: number | undefined
} {
  const leer = (valor: string | undefined, campo: string): number | undefined => {
    if (valor === undefined) return undefined
    const anio = Number(anioDe(valor, campo))
    if (anio < ANIO_MINIMO || anio > ANIO_MAXIMO) {
      throw new ArgumentoInvalidoError(
        `«${campo}» en la SIC va entre ${ANIO_MINIMO} y ${ANIO_MAXIMO}: recibí ${anio}.`,
      )
    }
    return anio
  }
  const d = leer(desde, 'desde')
  const h = leer(hasta, 'hasta')
  if (d !== undefined && h !== undefined && d > h) {
    throw new ArgumentoInvalidoError(`El rango de años está invertido: desde ${d} es posterior a hasta ${h}.`)
  }
  return { ...(d === undefined ? {} : { desde: d }), ...(h === undefined ? {} : { hasta: h }) }
}

export function limiteDe(opciones: {
  readonly valor: number | undefined
  readonly defecto: number
  readonly maximo: number
  readonly corte: Corte
  readonly aviso: string
}): number {
  const limite = opciones.valor ?? opciones.defecto
  if (limite > opciones.maximo) {
    throw new ArgumentoInvalidoError(
      `«limite» en ${NOMBRE_CORTE[opciones.corte]} llega a ${opciones.maximo} por llamada: recibí ${limite}. ` +
        opciones.aviso,
    )
  }
  return limite
}

export const paginaDe = (valor: number | undefined): number => Math.max(Math.trunc(valor ?? 1), 1)

const COMILLAS = /^["«“](.+)["»”]$/s

/** Quita las comillas de la frase exacta. `exacto`, si se pasó, manda sobre las comillas y el defecto. */
export function palabrasDe(palabras: string, exacto: boolean | undefined, porDefecto = false): {
  readonly texto: string
  readonly comillas: boolean
  readonly exacto: boolean
} {
  const limpio = palabras.trim()
  const comillas = COMILLAS.exec(limpio)
  return {
    texto: (comillas?.[1] ?? limpio).trim(),
    comillas: comillas !== null,
    exacto: exacto ?? (comillas !== null ? true : porDefecto),
  }
}

function bloqueDe(valor: string | undefined): number {
  const texto = (valor ?? '0').trim()
  const bloque = Number(texto)
  if (!/^\d+$/.test(texto) || !Number.isSafeInteger(bloque)) {
    throw new ArgumentoInvalidoError(
      `«desde» en una lectura es el índice del bloque donde empezar, un entero desde 0; lo da la respuesta ` +
        `anterior. Recibí «${valor}».`,
    )
  }
  return bloque
}

// La lectura y la lista comparten el esquema plano, así que aquí se decide qué significa cada campo.
export const seccionDe = (r: Crudo): SeccionLectura | undefined =>
  r.seccion === 'citada_por' ? undefined : r.seccion

/** `buscar` recorre la providencia entera: una `seccion` a la vez no se aplica y se dice. */
export const avisoSeccionConBuscar = (
  seccion: SeccionLectura | undefined,
  buscar: string | undefined,
): string[] =>
  seccion !== undefined && buscar !== undefined
    ? [`Se ignoró seccion="${seccion}": buscar recorre la providencia entera y cada bloque va rotulado con su parte.`]
    : []

export const CAMPOS_DE_LECTURA: ReadonlyArray<keyof Crudo> = ['seccion', 'buscar', 'desde', 'limite_caracteres', 'notas', 'cabecera', 'exacto']

export function paramsLectura(r: Crudo, avisos: ReadonlyArray<string>): ParamsLectura {
  if (r.hasta !== undefined) {
    throw new ArgumentoInvalidoError(
      '«hasta» acota por fecha una lista; una lectura avanza con «desde» (el índice del bloque) y ' +
        '«limite_caracteres».',
    )
  }
  if (r.limite !== undefined) {
    throw new ArgumentoInvalidoError(
      '«limite» cuenta resultados de una lista; en una lectura el tamaño se pide con «limite_caracteres».',
    )
  }
  if (r.pagina !== undefined) {
    throw new ArgumentoInvalidoError(
      '«pagina» recorre una lista de resultados; para avanzar una lectura usa «desde» (el índice del bloque).',
    )
  }
  if (r.seccion === 'citada_por') {
    throw new ArgumentoInvalidoError(
      '«seccion»="citada_por" lista providencias y no lee texto: úsala sin buscar ni desde, con tipo, numero y ' +
        'anio de la sentencia.',
    )
  }
  const extra = [...avisoSeccionConBuscar(r.seccion, r.buscar), ...avisoExactoSinBuscar(r.exacto, r.buscar)]
  return {
    ...(r.seccion === undefined ? {} : { seccion: r.seccion }),
    ...(r.buscar === undefined ? {} : { buscar: r.buscar }),
    desde: bloqueDe(r.desde),
    limiteCaracteres: r.limite_caracteres ?? CARACTERES_POR_DEFECTO,
    notas: notasDe(r.notas),
    cabecera: r.cabecera ?? false,
    exacto: r.exacto ?? false,
    avisos: [...avisos, ...extra],
  }
}