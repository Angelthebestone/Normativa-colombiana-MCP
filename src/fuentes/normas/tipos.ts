import type { ConsultaNorma, Hallazgo, Ref } from '../../nucleo/consulta.ts'

export type Busqueda = {
  readonly hallazgos: ReadonlyArray<Hallazgo>
  readonly nota?: string
  readonly cobertura?: string
}

export type NotaDeArticulo = { readonly articulo: string; readonly nota: string }

export type Lectura = {
  readonly titulo: string
  readonly url: string
  readonly texto: string
  readonly sinTexto?: string
  readonly ficha: ReadonlyArray<string>
  readonly notas?: ReadonlyArray<NotaDeArticulo>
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
