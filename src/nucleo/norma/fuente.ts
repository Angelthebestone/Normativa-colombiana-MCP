import type { NotaDeArticulo } from '../parse/avance_juridico.ts'
import type { PaginasSinTexto } from '../pdf/ilegibles.ts'
import type { CitaOficial } from './cita_oficial.ts'
import type { ConsultaNorma, Hallazgo, Ref } from './consulta.ts'
import { identidadDeTitulo } from './identidad.ts'

export type Busqueda = {
  readonly hallazgos: ReadonlyArray<Hallazgo>
  readonly nota?: string
  readonly omitida?: string
  readonly cobertura?: string
  readonly limitaciones?: string
}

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

export type FuenteNorma = {
  readonly clave: string
  readonly nombre: string
  readonly sola?: true
  buscar(consulta: ConsultaNorma, limite: number): Promise<Busqueda>
  leer(ref: Ref): Promise<Lectura>
}

export const hallazgoDe = (ref: Ref, d: Omit<Hallazgo, 'ref' | 'identidad'>): Hallazgo => ({ ...d, ref, identidad: identidadDeTitulo(d.titulo) })

export function refDe<F extends Ref['fuente']>(ref: Ref, fuente: F): Extract<Ref, { fuente: F }> {
  if (ref.fuente !== fuente) throw new Error(`Una ref de "${ref.fuente}" no se lee en "${fuente}".`)
  return ref as Extract<Ref, { fuente: F }>
}
