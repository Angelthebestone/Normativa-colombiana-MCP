export type Camara = 'camara' | 'senado'

export type FuenteDeProyecto = Camara | 'sucop'

export type ClaseDeProyecto = 'ley' | 'acto_legislativo' | 'decreto' | 'resolucion'

/** El número con que una cámara radicó el proyecto: «311/2024S» es Senado, número 311, año 2024. */
export type NumeroDeProyecto = { readonly camara: Camara; readonly numero: string; readonly anio: string; readonly acumulado?: true }

/** Un documento que el portal asocia al proyecto; sin `url`, solo se conoce su gaceta. */
export type Documento = { readonly etapa: string; readonly url?: string; readonly gaceta?: string }

export type ProyectoDeLey = {
  readonly clase: 'ley' | 'acto_legislativo'
  readonly fuente: Camara
  readonly id: string
  readonly numeros: ReadonlyArray<NumeroDeProyecto>
  readonly legislatura: string
  readonly titulo: string
  readonly autores: string
  readonly estadoPublicado: string
  readonly url: string
  readonly documentos: ReadonlyArray<Documento>
  readonly objeto?: string
  readonly comision?: string
  readonly fechas?: string
  /** El texto con que la fuente dice en qué ley terminó; no se comprueba. */
  readonly leySegunFuente?: string
}

export type ProyectoDeNorma = {
  readonly clase: 'decreto' | 'resolucion'
  readonly fuente: 'sucop'
  readonly id: string
  readonly codigo: string
  readonly titulo: string
  readonly entidad: string
  readonly estadoPublicado: string
  readonly apertura: string
  readonly cierre: string
  readonly url: string
  readonly documentos: ReadonlyArray<Documento>
}

export type Proyecto = ProyectoDeLey | ProyectoDeNorma

export type FiltroDeProyectos = {
  readonly clase?: ClaseDeProyecto
  readonly numero?: string
  readonly anio?: string
  readonly palabras?: string
  readonly entidad?: string
  readonly limite: number
}

/** Lo que una fuente halló, o por qué no se le preguntó; un fallo se lanza. */
export type Hallados = { readonly proyectos: ReadonlyArray<Proyecto>; readonly declarados?: number; readonly nota?: string } | { readonly omitida: string }

/** Legislatura o fecha de presentación: el siglo de un año de dos dígitos sale de aquí. */
export type ContextoDeNumero = { readonly legislatura?: string; readonly fecha?: string }

const NUMERO = /(\d{1,4})\s*\/\s*(\d{2}|\d{4})(?!\d)/g
const ACUMULADO = /\bacum(?:ulado)?\b/i
const ANIO = /\b((?:19|20)\d{2})\b/g

const añosDe = (texto: string | undefined): ReadonlyArray<string> => [...(texto ?? '').matchAll(ANIO)].map((m) => m[1]!)

/** El siglo de la legislatura o de la fecha; si no hay contexto, el umbral de 1990. */
function anioDe(crudo: string, contexto: ContextoDeNumero | undefined): string {
  if (crudo.length === 4) return crudo
  const aa = crudo.padStart(2, '0')
  const años = [...añosDe(contexto?.legislatura), ...añosDe(contexto?.fecha)]
  const porSufijo = años.find((y) => y.endsWith(aa))
  if (porSufijo) return porSufijo
  const siglo = años[0]?.slice(0, 2)
  const candidato = `${siglo ?? (Number(aa) >= 90 ? '19' : '20')}${aa}`
  const legs = añosDe(contexto?.legislatura)
  // «030/19» en la legislatura 1991-1992 no es 1919 ni 2019: manda la fecha o el año en que empieza (medido el 2026-12-29).
  if (legs.length && !legs.includes(candidato) && !años.some((y) => y.endsWith(aa))) return añosDe(contexto?.fecha)[0] ?? legs[0]!
  return candidato
}

const numerosEn = (texto: string, camara: Camara, contexto: ContextoDeNumero | undefined, acumulado: boolean): ReadonlyArray<NumeroDeProyecto> =>
  [...texto.matchAll(NUMERO)].map(([, numero = '', anio = '']) => ({
    camara,
    numero: numero.padStart(3, '0'),
    anio: anioDe(anio, contexto),
    ...(acumulado ? { acumulado: true as const } : {}),
  }))

/** Todos los números de un campo; los acumulados («166/23 Acum 192/23») salen marcados. */
export const numerosDe = (texto: string | null | undefined, camara: Camara, contexto?: ContextoDeNumero): ReadonlyArray<NumeroDeProyecto> => {
  const t = texto ?? ''
  const corte = t.search(ACUMULADO)
  if (corte < 0) return numerosEn(t, camara, contexto, false)
  return [...numerosEn(t.slice(0, corte), camara, contexto, false), ...numerosEn(t.slice(corte), camara, contexto, true)]
}

export const sinCeros = (numero: string): string => numero.replace(/^0+(?=\d)/, '')

export const esElNumero = (n: NumeroDeProyecto, numero: string, anio: string | undefined): boolean =>
  sinCeros(n.numero) === sinCeros(numero) && (!anio || n.anio === anio)

export const refDeProyecto = (p: Pick<Proyecto, 'fuente' | 'id'>): string => `proyecto:${p.fuente}:${p.id}`
