import { anioBogota } from '../fecha.ts'
import { codigoCitado } from '../norma/codigos.ts'
import { normalizarNumero } from '../norma/identidad.ts'
import { institucionDe, PATRON_INSTITUCION } from '../norma/cobertura.ts'
import { ArgumentoInvalidoError } from '../parse/errores.ts'
import { paraComparar, sinTildes } from '../parse/texto.ts'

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

export type Cita = {
  tipo: string
  numero: string
  anio?: string | undefined
  articulo?: string | undefined
  sentencia?: string | undefined
  codigo?: string | undefined
  institucion?: string | undefined
}

const TIPOS: Record<string, number> = {
  'acto legislativo': 2,
  acuerdo: 3,
  auto: 1205,
  circular: 6,
  'circular conjunta': 184,
  'circular externa': 825,
  'circular unificada': 845,
  concepto: 7,
  'concepto marco': 785,
  'constitucion politica': 8,
  'criterio unificado': 988,
  decreto: 11,
  'decreto ley': 986,
  directiva: 13,
  'documento conpes': 985,
  estatutos: 905,
  ley: 18,
  reglamento: 989,
  resolucion: 29,
  sentencia: 30,
}

const NOMBRES_TIPO = Object.keys(TIPOS).sort((a, b) => b.length - a.length).join('|')

const expandirAnio = (yy: string): string => {
  const n = Number(yy)
  return String(n >= 50 ? 1900 + n : 2000 + n)
}

const RE_ARTICULO = /\bart(?:[íi]culo|\.)?\s*([\d]+(?:[.-][\d]+)*[A-Za-z]?)/i
const RE_SENTENCIA = /\b(C|T|SU|Su|A|[cta](?=-)|su(?=-))[\s.-]*(\d{1,4})\s*(?:[/-]|\s+[dD][eE]\s+)\s*(\d{4}|\d{2})\b/
const ANTECEDE_UN_TIPO = /(?:resolucion|circular|decreto|ley|acuerdo|concepto|directiva)(?:\s+n[º°o.]{0,2})?\s*$/i
const EMISOR = String.raw`(?:\s+(?:de\s+(?:la\s+|el\s+)?|del\s+)?(${PATRON_INSTITUCION})\b)`
const RE_TIPO_NUM = new RegExp(
  String.raw`\b(${NOMBRES_TIPO})${EMISOR}?\s*(?:n[º°o.]{0,2}\s*)?(\d{1,3}(?:\.\d{3})+|\d+(?:-\d+)?)(?:\s*(?:de|del|/)\s*(\d{4}|\d{2})\b)?${EMISOR}?`,
  'i',
)
const RE_NUMERO_CREG = /(\bCREG\s+)(\d{3})\s+(\d{2,3})\b/i
const RE_CONSTITUCION = /\bconstituci[oó]n\b/i

export function parsearCita(original: string): Cita | null {
  const texto = sinTildes(original.replace(RE_NUMERO_CREG, '$1$2-$3'))
  const art = texto.match(RE_ARTICULO)?.[1]

  const s = texto.match(RE_SENTENCIA)
  if (s && !ANTECEDE_UN_TIPO.test(texto.slice(0, s.index))) {
    const letra = s[1]!.toUpperCase()
    const num = s[2]!
    const anio = s[3]!.length === 4 ? s[3]! : expandirAnio(s[3]!)
    return {
      tipo: letra === 'A' ? 'Auto' : 'Sentencia',
      numero: num,
      anio,
      articulo: art,
      sentencia: `${letra}-${num.padStart(3, '0')}/${anio.slice(-2)}`,
    }
  }

  const m = texto.match(RE_TIPO_NUM)

  const cod = codigoCitado(texto)
  const con = texto.match(RE_CONSTITUCION)?.index
  if (con !== undefined && con <= (cod?.indice ?? Infinity) && con < (m?.index ?? Infinity)) {
    return { tipo: 'constitucion politica', numero: '1', anio: '1991', articulo: art }
  }
  if (cod && (!m || m.index === undefined || cod.indice < m.index)) {
    return {
      tipo: cod.codigo.tipo,
      numero: cod.codigo.numero,
      anio: cod.codigo.anio,
      articulo: art,
      codigo: cod.codigo.nombre,
    }
  }

  if (!m) return null

  const tipoTexto = paraComparar(m[1]!)
  const anioBruto = m[4]
  const institucion = institucionDe(m[2] ?? m[5] ?? '')?.id
  return {
    institucion,
    tipo: tipoTexto,
    numero: normalizarNumero(m[3]!),
    anio: anioBruto ? (anioBruto.length === 4 ? anioBruto : expandirAnio(anioBruto)) : undefined,
    articulo: art,
  }
}

export const idTipo = (tipo: string): number | undefined => {
  const clave = paraComparar(tipo)
  return Object.hasOwn(TIPOS, clave) ? TIPOS[clave] : undefined
}

export function rutaDeSentencia(texto: string): string | null {
  const c = parsearCita(texto)
  if (c?.tipo === 'auto' && c.anio && !c.institucion) return `autos/${c.anio}/A${c.numero.padStart(3, '0')}-${c.anio.slice(-2)}.htm`
  if (!c?.sentencia || !c.anio) return null
  // La relatoría escribe las de unificación sin guion: SU039-97 y SU122-22 (medido el 2026-12-21).
  const archivo = c.sentencia.replace('/', '-').replace(/^SU-/, 'SU')
  return archivo.startsWith('A-') ? `autos/${c.anio}/A${archivo.slice(2)}.htm` : `${c.anio}/${archivo}.htm`
}
