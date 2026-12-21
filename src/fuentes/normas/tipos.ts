import type { ConsultaNorma, Hallazgo, Ref } from '../../nucleo/norma/consulta.ts'
import type { CitaOficial } from '../../nucleo/norma/cita_oficial.ts'
import type { PaginasSinTexto } from '../../nucleo/pdf/ilegibles.ts'
import { identidadDeTitulo } from '../../nucleo/norma/identidad.ts'

export type Busqueda = {
  readonly hallazgos: ReadonlyArray<Hallazgo>
  readonly nota?: string
  readonly omitida?: string
  readonly cobertura?: string
  readonly limitaciones?: string
}

export type NotaDeArticulo = { readonly articulo: string; readonly nota: string }

export type Lectura = {
  readonly titulo: string
  readonly url: string
  readonly texto: string
  readonly sinTexto?: string
  readonly ilegibles?: PaginasSinTexto
  readonly urlPdf?: string
  readonly ficha: ReadonlyArray<string>
  readonly notas?: ReadonlyArray<NotaDeArticulo>
  readonly cita?: CitaOficial
}

export function hallazgoDe(
  ref: Ref,
  d: { titulo: string; resumen: string; url: string; emisor: string; estado?: string | undefined },
): Hallazgo {
  const { estado, ...resto } = d
  const identidad = identidadDeTitulo(d.titulo)
  return { ...resto, ref, ...(estado === undefined ? {} : { estado }), ...(identidad === undefined ? {} : { identidad }) }
}

export type FuenteNorma = {
  readonly clave: string
  readonly nombre: string
  buscar(consulta: ConsultaNorma, limite: number): Promise<Busqueda>
  leer?(ref: Ref): Promise<Lectura>
}

const esDe = <F extends Ref['fuente']>(ref: Ref, fuente: F): ref is Extract<Ref, { fuente: F }> =>
  ref.fuente === fuente

export function refDe<F extends Ref['fuente']>(ref: Ref, fuente: F): Extract<Ref, { fuente: F }> {
  if (!esDe(ref, fuente)) throw new Error(`Una ref de "${ref.fuente}" no se lee en "${fuente}".`)
  return ref
}
