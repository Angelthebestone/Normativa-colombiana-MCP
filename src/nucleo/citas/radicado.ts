import { ArgumentoInvalidoError } from '../parse/errores.ts'
import { anioBogota } from '../fecha.ts'

export type Radicado = { readonly formateado: string; readonly corporacion: 'consejo-de-estado' | 'corte-suprema' | 'desconocida'; readonly componentes: string }

const DEPARTAMENTOS: Record<string, string> = {
  '05': 'Antioquia', '08': 'Atlántico', '11': 'Bogotá D.C.', '13': 'Bolívar', '15': 'Boyacá', '17': 'Caldas',
  '18': 'Caquetá', '19': 'Cauca', '20': 'Cesar', '23': 'Córdoba', '25': 'Cundinamarca', '27': 'Chocó',
  '41': 'Huila', '44': 'La Guajira', '47': 'Magdalena', '50': 'Meta', '52': 'Nariño', '54': 'Norte de Santander',
  '63': 'Quindío', '66': 'Risaralda', '68': 'Santander', '70': 'Sucre', '73': 'Tolima', '76': 'Valle del Cauca',
  '81': 'Arauca', '85': 'Casanare', '86': 'Putumayo', '88': 'Archipiélago de San Andrés y Providencia',
  '91': 'Amazonas', '94': 'Guainía', '95': 'Guaviare', '97': 'Vaupés', '99': 'Vichada',
}

const DE_CONSEJO = 'consejo-de-estado'
// Por especialidad y sala.
const CORPORACIONES: Readonly<Record<string, readonly [Radicado['corporacion'], string]>> = {
  '0315': [DE_CONSEJO, ''],
  '0325': [DE_CONSEJO, ' (Sección Segunda (Subsección B))'],
  '0328': [DE_CONSEJO, ' (Sección Quinta)'],
  '0203': ['corte-suprema', ' (Sala de Casación Civil)'],
}

const PARTES = /^(\d{5})(\d{2})(\d{2})(\d{3})(\d{4})(\d{5})(\d{2})$/

/** @example radicadoOMuere('11001032800020220013200').formateado // '11001-03-28-000-2022-00132-00' */
export function radicadoOMuere(d: string): Radicado {
  const partes = PARTES.exec(d.replace(/\D/g, ''))?.slice(1)
  const [dane = '', especialidad = '', sala = '', despacho, anio, consecutivo, instancia] = partes ?? []
  if (partes && Number(anio) >= 1900 && Number(anio) <= anioBogota() + 1) {
    const [corporacion, seccion] = CORPORACIONES[especialidad + sala] ?? ['desconocida', '']
    return {
      formateado: partes.join('-'),
      corporacion,
      componentes: `Dígitos: DANE ${dane} (${DEPARTAMENTOS[dane.slice(0, 2)] ?? 'departamento no identificado'}) · especialidad ${especialidad} · sala/sección ${sala}${seccion} · despacho ${despacho} · año ${anio} · consecutivo ${consecutivo} · instancia/recurso ${instancia}`,
    }
  }
  throw new ArgumentoInvalidoError(
    `«${d}» no es un radicado judicial válido: hacen falta 23 dígitos y un año entre 1900 y ${anioBogota() + 1}. Escríbelo como 11001-03-28-000-2022-00132-00 (o los 23 dígitos de corrido): 5 del DANE, 2 de especialidad, 2 de sala, 3 de despacho, 4 del año, 5 del consecutivo y 2 de instancia.`,
  )
}
