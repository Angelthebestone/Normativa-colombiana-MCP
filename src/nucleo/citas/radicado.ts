/**
 * Radicado Judicial Único de 23 dígitos: 5 del DANE (departamento + municipio) ·
 * 2 de especialidad/jurisdicción · 2 de sala/sección · 3 de despacho · 4 del año
 * · 5 del consecutivo · 2 de instancia o recurso. Circula con guiones, con
 * espacios o de corrido, y SAMAI lo indexa CON guiones.
 *
 * Un radicado se identifica por SUS dígitos, no por el portal donde apareció.
 * Solo dos parejas de especialidad+sala son de una alta corte —`03xx` el Consejo
 * de Estado y `0203` la Corte Suprema, Sala Civil—; el resto son juzgados y
 * tribunales de instancia, y atribuirles una corporación fue un error real: un
 * Juzgado 38 Civil del Circuito de Bogotá (`11001-31-03-…`) se leyó como Corte
 * Suprema. Lo que no esté medido se dice como desconocido.
 */
import { ArgumentoInvalidoError } from '../parse/errores.ts'
import { anioBogota } from '../fecha.ts'

export type Corporacion = 'consejo-de-estado' | 'corte-suprema' | 'desconocida'

export type Radicado = {
  /** Los 23 dígitos, sin separadores. */
  readonly digitos: string
  /** 11001-03-28-000-2022-00132-00: la forma en que lo indexa SAMAI. */
  readonly formateado: string
  readonly dane: string
  /** Nombre del departamento por sus 2 primeros dígitos; '' si no está en la tabla. */
  readonly departamento: string
  /** Dígitos 6-7. */
  readonly especialidad: string
  /** Dígitos 8-9. */
  readonly sala: string
  readonly despacho: string
  readonly anio: string
  readonly consecutivo: string
  /** Dígitos 22-23. */
  readonly instancia: string
  readonly corporacion: Corporacion
  /** Sala o sección que fijan los dígitos 6-9; '' cuando no la fijan. */
  readonly etiqueta: string
}

/** Departamentos por los 2 primeros dígitos del DANE (33 entradas); sitúan la providencia. */
const DEPARTAMENTOS: Record<string, string> = {
  '05': 'Antioquia', '08': 'Atlántico', '11': 'Bogotá D.C.', '13': 'Bolívar', '15': 'Boyacá', '17': 'Caldas',
  '18': 'Caquetá', '19': 'Cauca', '20': 'Cesar', '23': 'Córdoba', '25': 'Cundinamarca', '27': 'Chocó',
  '41': 'Huila', '44': 'La Guajira', '47': 'Magdalena', '50': 'Meta', '52': 'Nariño', '54': 'Norte de Santander',
  '63': 'Quindío', '66': 'Risaralda', '68': 'Santander', '70': 'Sucre', '73': 'Tolima', '76': 'Valle del Cauca',
  '81': 'Arauca', '85': 'Casanare', '86': 'Putumayo', '88': 'Archipiélago de San Andrés y Providencia',
  '91': 'Amazonas', '94': 'Guainía', '95': 'Guaviare', '97': 'Vaupés', '99': 'Vichada',
}

/**
 * Corporación y sala por los dígitos 6-9, solo donde los dígitos la fijan. El
 * número al lado es cuántos radicados reales la respaldan (medido el 2026-09-28
 * sobre las consultas temáticas de la relatoría de SAMAI).
 */
const POR_PREFIJO: Record<string, { corporacion: Corporacion; etiqueta: string }> = {
  '0315': { corporacion: 'consejo-de-estado', etiqueta: '' }, // 11, repartidos entre seis secciones
  '0325': { corporacion: 'consejo-de-estado', etiqueta: 'Sección Segunda (Subsección B)' }, // 3
  '0328': { corporacion: 'consejo-de-estado', etiqueta: 'Sección Quinta' }, // 7
  '0203': { corporacion: 'corte-suprema', etiqueta: 'Sala de Casación Civil' }, // 5
}

const LARGO = 23

/**
 * Los 23 dígitos `d`, con o sin separadores, como radicado. `null` cuando no son
 * 23 o el año es imposible (fuera de 1900..año actual + 1: los portales publican
 * el año en curso y el siguiente antes de que empiece). O(n) sobre la entrada.
 */
export function parsearRadicado(d: string): Radicado | null {
  const digitos = d.replace(/\D/g, '')
  if (digitos.length !== LARGO) return null
  const [dane, especialidad, sala, despacho, anio, consecutivo, instancia] = [
    digitos.slice(0, 5),
    digitos.slice(5, 7),
    digitos.slice(7, 9),
    digitos.slice(9, 12),
    digitos.slice(12, 16),
    digitos.slice(16, 21),
    digitos.slice(21),
  ] as [string, string, string, string, string, string, string]
  const n = Number(anio)
  if (n < 1900 || n > anioBogota() + 1) return null
  const conocido = POR_PREFIJO[`${especialidad}${sala}`]
  return {
    digitos,
    formateado: `${dane}-${especialidad}-${sala}-${despacho}-${anio}-${consecutivo}-${instancia}`,
    dane,
    departamento: DEPARTAMENTOS[dane.slice(0, 2)] ?? '',
    especialidad,
    sala,
    despacho,
    anio,
    consecutivo,
    instancia,
    corporacion: conocido?.corporacion ?? 'desconocida',
    etiqueta: conocido?.etiqueta ?? '',
  }
}

/** Lo mismo, o el error que dice qué se esperaba: el radicado es la entrada de una herramienta. */
export function radicadoOMuere(d: string): Radicado {
  const r = parsearRadicado(d)
  if (r) return r
  throw new ArgumentoInvalidoError(
    `«${d}» no es un radicado judicial válido: hacen falta 23 dígitos y un año entre 1900 y ${anioBogota() + 1}. ` +
      'Escríbelo como 11001-03-28-000-2022-00132-00 (o los 23 dígitos de corrido): 5 del DANE, 2 de ' +
      'especialidad, 2 de sala, 3 de despacho, 4 del año, 5 del consecutivo y 2 de instancia.',
  )
}

/** Los grupos del radicado en una línea: lo único que los dígitos dicen del proceso. */
export function componentes(r: Radicado): string {
  const seccion = r.etiqueta ? ` (${r.etiqueta})` : ''
  return (
    `Dígitos: DANE ${r.dane} (${r.departamento || 'departamento no identificado'}) · especialidad ` +
    `${r.especialidad} · sala/sección ${r.sala}${seccion} · despacho ${r.despacho} · año ${r.anio} · ` +
    `consecutivo ${r.consecutivo} · instancia/recurso ${r.instancia}`
  )
}
