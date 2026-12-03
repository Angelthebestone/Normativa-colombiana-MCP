/**
 * Lo que una fuente tiene que saber hacer para participar en la búsqueda y la
 * lectura de normas. Añadir una fuente es añadir una fila en `registro.ts`.
 */
import type { ConsultaNorma, Hallazgo, Ref } from '../../nucleo/consulta.ts'

export type Busqueda = {
  readonly hallazgos: ReadonlyArray<Hallazgo>
  /** Lo que hay que advertir de esta consulta (filtro ignorado, solo el año en curso…). */
  readonly nota?: string
  /** Qué no cubre la fuente: se dice cuando no aparece nada, para no leerlo como inexistencia. */
  readonly cobertura?: string
}

/** Una anotación que la fuente publica aparte del articulado, sobre un artículo concreto. */
export type NotaDeArticulo = { readonly articulo: string; readonly nota: string }

export type Lectura = {
  readonly titulo: string
  readonly url: string
  /** Vacío cuando no hay texto que leer; el motivo va en `sinTexto`. */
  readonly texto: string
  readonly sinTexto?: string
  /** Líneas de la ficha de la fuente, copiadas sin interpretar. */
  readonly ficha: ReadonlyArray<string>
  readonly notas?: ReadonlyArray<NotaDeArticulo>
}

export type FuenteNorma = {
  /** Clave de la variable FUENTES con la que el operador la apaga. */
  readonly clave: string
  readonly nombre: string
  buscar(consulta: ConsultaNorma, limite: number): Promise<Busqueda>
  leer?(ref: Ref): Promise<Lectura>
}

const esDe = <F extends Ref['fuente']>(ref: Ref, fuente: F): ref is Extract<Ref, { fuente: F }> =>
  ref.fuente === fuente

/** Estrecha la ref a la forma de la fuente que la va a leer. */
export function refDe<F extends Ref['fuente']>(ref: Ref, fuente: F): Extract<Ref, { fuente: F }> {
  if (!esDe(ref, fuente)) throw new Error(`Una ref de "${ref.fuente}" no se lee en "${fuente}".`)
  return ref
}
