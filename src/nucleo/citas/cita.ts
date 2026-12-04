import { codigoCitado } from '../norma/codigos.ts'
import { institucionDe, PATRON_INSTITUCION } from '../norma/instituciones.ts'
import { normalizarNumero } from '../norma/identidad.ts'
import { sinTildes } from '../parse/texto.ts'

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

const normaliza = (s: string) => sinTildes(s).toLowerCase().trim()

const expandirAnio = (yy: string): string => {
  const n = Number(yy)
  return String(n >= 50 ? 1900 + n : 2000 + n)
}

// El guion es parte del número en el Estatuto Tributario («art. 771-5»).
const RE_ARTICULO = /\bart(?:[íi]culo|\.)?\s*([\d]+(?:[.-][\d]+)*[A-Za-z]?)/i
const RE_SENTENCIA = /\b(C|T|SU|A)[\s.-]*(\d{1,4})\s*(?:[/-]|\s+de\s+)\s*(\d{2,4})\b/i
// Sin tope de dígitos en número para no partir cifras largas antes del año.
const EMISOR = String.raw`(?:\s+(?:de\s+(?:la\s+|el\s+)?|del\s+)?(${PATRON_INSTITUCION})\b)`
const RE_TIPO_NUM = new RegExp(
  String.raw`\b(${NOMBRES_TIPO})${EMISOR}?\s*(?:n[º°o.]{0,2}\s*)?(\d+(?:-\d+)?)(?:\s*(?:de|del|/)\s*(\d{4}|\d{2}))?${EMISOR}?`,
  'i',
)
// La CREG numera desde 2020 con dos bloques separados por un espacio: "101 072".
const RE_NUMERO_CREG = /(\bCREG\s+)(\d{3})\s+(\d{2,3})\b/i
// Exige «ción» para no casar con «Constitucional» ni «inconstitucional».
const RE_CONSTITUCION = /\bconstituci[oó]n\b/i

export function parsearCita(original: string): Cita | null {
  // `sinTildes` sustituye carácter a carácter: las posiciones siguen valiendo en el original.
  const texto = sinTildes(original.replace(RE_NUMERO_CREG, '$1$2-$3'))
  const art = texto.match(RE_ARTICULO)?.[1]

  const s = texto.match(RE_SENTENCIA)
  if (s) {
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

  // Con código y decreto equivalente, gana la referencia que aparece antes.
  const cod = codigoCitado(texto)
  // La Constitución se cita por nombre como un código sin estar en CODIGOS; gana la que aparece antes.
  const con = texto.match(RE_CONSTITUCION)?.index
  if (con !== undefined && con < (cod?.indice ?? Infinity) && con < (m?.index ?? Infinity)) {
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

  const tipoTexto = normaliza(m[1]!)
  const anioBruto = m[4]
  const institucion = institucionDe(m[2] ?? m[5] ?? '')?.id
  return {
    ...(institucion ? { institucion } : {}),
    tipo: tipoTexto,
    numero: normalizarNumero(m[3]!),
    anio: anioBruto ? (anioBruto.length === 4 ? anioBruto : expandirAnio(anioBruto)) : undefined,
    articulo: art,
  }
}

export const idTipo = (tipo: string): number | undefined => TIPOS[normaliza(tipo)]

export function rutaDeSentencia(texto: string): string | null {
  const c = parsearCita(texto)
  if (!c?.sentencia || !c.anio) return null
  return `${c.anio}/${c.sentencia.replace('/', '-')}.htm`
}
