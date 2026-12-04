import { ArgumentoInvalidoError } from '../parse/errores.ts'
import { anioBogota } from '../fecha.ts'

type Corporacion = 'consejo-de-estado' | 'corte-suprema' | 'desconocida'

export type Radicado = {
  readonly digitos: string
  readonly formateado: string
  readonly dane: string
  readonly departamento: string
  readonly especialidad: string
  readonly sala: string
  readonly despacho: string
  readonly anio: string
  readonly consecutivo: string
  readonly instancia: string
  readonly corporacion: Corporacion
  readonly etiqueta: string
}

const DEPARTAMENTOS: Record<string, string> = {
  '05': 'Antioquia', '08': 'Atlántico', '11': 'Bogotá D.C.', '13': 'Bolívar', '15': 'Boyacá', '17': 'Caldas',
  '18': 'Caquetá', '19': 'Cauca', '20': 'Cesar', '23': 'Córdoba', '25': 'Cundinamarca', '27': 'Chocó',
  '41': 'Huila', '44': 'La Guajira', '47': 'Magdalena', '50': 'Meta', '52': 'Nariño', '54': 'Norte de Santander',
  '63': 'Quindío', '66': 'Risaralda', '68': 'Santander', '70': 'Sucre', '73': 'Tolima', '76': 'Valle del Cauca',
  '81': 'Arauca', '85': 'Casanare', '86': 'Putumayo', '88': 'Archipiélago de San Andrés y Providencia',
  '91': 'Amazonas', '94': 'Guainía', '95': 'Guaviare', '97': 'Vaupés', '99': 'Vichada',
}

// Medido el 2026-09-28 en SAMAI: solo estas parejas 6-9 fijan corporación y sala.
const POR_PREFIJO: Record<string, { corporacion: Corporacion; etiqueta: string }> = {
  '0315': { corporacion: 'consejo-de-estado', etiqueta: '' }, // 11, repartidos entre seis secciones
  '0325': { corporacion: 'consejo-de-estado', etiqueta: 'Sección Segunda (Subsección B)' }, // 3
  '0328': { corporacion: 'consejo-de-estado', etiqueta: 'Sección Quinta' }, // 7
  '0203': { corporacion: 'corte-suprema', etiqueta: 'Sala de Casación Civil' }, // 5
}

const LARGO = 23

function parsearRadicado(d: string): Radicado | null {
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

export function radicadoOMuere(d: string): Radicado {
  const r = parsearRadicado(d)
  if (r) return r
  throw new ArgumentoInvalidoError(
    `«${d}» no es un radicado judicial válido: hacen falta 23 dígitos y un año entre 1900 y ${anioBogota() + 1}. ` +
      'Escríbelo como 11001-03-28-000-2022-00132-00 (o los 23 dígitos de corrido): 5 del DANE, 2 de ' +
      'especialidad, 2 de sala, 3 de despacho, 4 del año, 5 del consecutivo y 2 de instancia.',
  )
}

export function componentes(r: Radicado): string {
  const seccion = r.etiqueta ? ` (${r.etiqueta})` : ''
  return (
    `Dígitos: DANE ${r.dane} (${r.departamento || 'departamento no identificado'}) · especialidad ` +
    `${r.especialidad} · sala/sección ${r.sala}${seccion} · despacho ${r.despacho} · año ${r.anio} · ` +
    `consecutivo ${r.consecutivo} · instancia/recurso ${r.instancia}`
  )
}
