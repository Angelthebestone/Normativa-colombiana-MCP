import { codigoCitado } from '../codigos.ts'
import { institucionDe, PATRON_INSTITUCION } from '../instituciones.ts'
import { normalizarNumero } from '../identidad.ts'
import { sinTildes } from '../parse/texto.ts'

export type Cita = {
  tipo: string
  numero: string
  anio?: string | undefined
  articulo?: string | undefined
  /** Forma canónica de la Corte Constitucional: C-337/11, T-099/24, SU-123/20. */
  sentencia?: string | undefined
  codigo?: string | undefined
  /** Id de la institución nombrada: "Resolución CREG 174 de 2021" → "creg". */
  institucion?: string | undefined
}

/** Ids de `tipdoc` en el Gestor: la ruta rápida no depende de su catálogo. */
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

/** 92 → 1992, 24 → 2024: la Corte Constitucional existe desde 1991. */
const expandirAnio = (yy: string): string => {
  const n = Number(yy)
  return String(n >= 50 ? 1900 + n : 2000 + n)
}

// El guion es parte del número en el Estatuto Tributario («art. 771-5»): quedarse con «771»
// devolvía otro artículo con toda la apariencia de ser el pedido.
const RE_ARTICULO = /\bart(?:[íi]culo|\.)?\s*([\d]+(?:[.-][\d]+)*[A-Za-z]?)/i
// Admite "C-337/11", "C-351 de 2013" y "T-099-24".
const RE_SENTENCIA = /\b(C|T|SU|A)[\s.-]*(\d{1,4})\s*(?:[/-]|\s+de\s+)\s*(\d{2,4})\b/i
// El número va entero: con tope de dígitos, «Ley 99999999 de 1800» se partía y el año quedaba
// fuera. La institución va antes del número («Resolución CREG 174») o tras el año («… de 2021 CREG»).
const EMISOR = String.raw`(?:\s+(?:de\s+(?:la\s+|el\s+)?|del\s+)?(${PATRON_INSTITUCION})\b)`
const RE_TIPO_NUM = new RegExp(
  String.raw`\b(${NOMBRES_TIPO})${EMISOR}?\s*(?:n[º°o.]{0,2}\s*)?(\d+(?:-\d+)?)(?:\s*(?:de|del|/)\s*(\d{4}|\d{2}))?${EMISOR}?`,
  'i',
)
// La CREG numera desde 2020 con dos bloques separados por un espacio: "101 072".
const RE_NUMERO_CREG = /(\bCREG\s+)(\d{3})\s+(\d{2,3})\b/i
// «Constitución», «… Política», «… de 1991». No casa con «Constitucional» ni con
// «inconstitucional»: exige «ción», no «cional».
const RE_CONSTITUCION = /\bconstituci[oó]n\b/i

export function parsearCita(original: string): Cita | null {
  // `sinTildes` sustituye carácter a carácter: las posiciones siguen valiendo en el original.
  const texto = sinTildes(original.replace(RE_NUMERO_CREG, '$1$2-$3'))
  const art = texto.match(RE_ARTICULO)?.[1]

  // Sentencias: C-337/11, T-099 de 2024, SU-123/20.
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

  /**
   * «Art. 191 del Código de Comercio» y «art. 191 del Decreto 410 de 1971» son la misma cita. Con las dos
   * referencias gana la que aparece ANTES: en «art. 217 del Código Civil, modificado por la Ley 1060 de 2006»
   * se cita el Código.
   */
  const cod = codigoCitado(texto)
  // La Constitución se cita por su nombre como un código, pero no lo es (no está contenida en
  // nada) y por eso no vive en CODIGOS. Misma precedencia: gana lo que aparece antes.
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

/**
 * Por convención de nombres del sitio: "C-337/11" → "2011/C-337-11.htm". Si alguna providencia se
 * sale del patrón, `obtenerTexto` la reporta inexistente.
 */
export function rutaDeSentencia(texto: string): string | null {
  const c = parsearCita(texto)
  if (!c?.sentencia || !c.anio) return null
  return `${c.anio}/${c.sentencia.replace('/', '-')}.htm`
}
