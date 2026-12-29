export type Camara = 'camara' | 'senado'

export type FuenteDeProyecto = Camara | 'sucop'

export type ClaseDeProyecto = 'ley' | 'acto_legislativo' | 'decreto' | 'resolucion'

/** El número con que una cámara radicó el proyecto: «311/2024S» es Senado, número 311, año 2024. */
export type NumeroDeProyecto = { readonly camara: Camara; readonly numero: string; readonly anio: string }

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

const NUMERO = /(\d{1,4})\s*\/\s*(\d{2}|\d{4})(?!\d)/g

// Los dos dígitos del Senado van de 1990 en adelante.
const anioDe = (crudo: string): string => (crudo.length === 4 ? crudo : `${Number(crudo) >= 90 ? 19 : 20}${crudo}`)

/** Todos los números de un campo; los acumulados («166/23 Acum 192/23») salen en orden. */
export const numerosDe = (texto: string | null | undefined, camara: Camara): ReadonlyArray<NumeroDeProyecto> =>
  [...(texto ?? '').matchAll(NUMERO)].map(([, numero = '', anio = '']) => ({ camara, numero: numero.padStart(3, '0'), anio: anioDe(anio) }))

export const sinCeros = (numero: string): string => numero.replace(/^0+(?=\d)/, '')

export const esElNumero = (n: NumeroDeProyecto, numero: string, anio: string | undefined): boolean =>
  sinCeros(n.numero) === sinCeros(numero) && (!anio || n.anio === anio)

export const refDeProyecto = (p: Pick<Proyecto, 'fuente' | 'id'>): string => `proyecto:${p.fuente}:${p.id}`
