import type { CitaOficial } from './cita_oficial.ts'
import { identidadDeTitulo } from './identidad.ts'
import type { NotaDeArticulo } from '../parse/avance_juridico.ts'
import { ArgumentoInvalidoError } from '../parse/errores.ts'
import type { PaginasSinTexto } from '../pdf/ilegibles.ts'

export type ConsultaNorma = {
  readonly tipo?: string
  readonly numero?: string
  readonly anio?: string
  readonly institucion?: string
  readonly palabras?: string
}

export type Ref =
  | { readonly fuente: 'gestor'; readonly id: string }
  | { readonly fuente: 'gestor_anexo'; readonly id: string; readonly ruta: string }
  | { readonly fuente: 'suin'; readonly id: string }
  | { readonly fuente: 'creg'; readonly ruta: string }
  | { readonly fuente: 'dian'; readonly link: string }
  | { readonly fuente: 'senado'; readonly archivo: string }
  | { readonly fuente: 'sectorial'; readonly entidad: string; readonly url: string }

export type Identidad = { readonly tipo: string; readonly numero: string; readonly anio: string }

export type Hallazgo = {
  readonly ref: Ref
  readonly titulo: string
  readonly resumen: string
  readonly url: string
  readonly estado?: string
  readonly identidad?: Identidad
  /** El año del acto cuando el portal no da un número con que identificarlo. */
  readonly anio?: string
  readonly emisor?: string
}

export function refATexto(ref: Ref): string {
  switch (ref.fuente) {
    case 'gestor':
    case 'suin':
      return `${ref.fuente}:${ref.id}`
    case 'gestor_anexo':
      return `gestor_anexo:${ref.id}:${ref.ruta}`
    case 'creg':
      return `creg:${ref.ruta}`
    case 'dian':
      return `dian:${ref.link}`
    case 'senado':
      return `senado:${ref.archivo}`
    case 'sectorial':
      return `sectorial:${ref.entidad}:${ref.url}`
    default: {
      const imposible: never = ref
      return imposible
    }
  }
}

const RE_ANEXO_DE_GESTOR = /^(\d+):(documentos\/[A-Za-z0-9_.%()+-]+\.(?:pdf|docx?))$/i

export function refDeTexto(texto: string): Ref {
  const [fuente, ...resto] = texto.trim().split(':')
  const valor = resto.join(':')
  if (fuente === 'gestor' && /^\d+$/.test(valor)) return { fuente, id: valor }
  if (fuente === 'suin' && /^\d+$/.test(valor)) return { fuente, id: valor }
  const anexo = fuente === 'gestor_anexo' ? RE_ANEXO_DE_GESTOR.exec(valor) : null
  if (fuente === 'gestor_anexo' && anexo) return { fuente, id: anexo[1]!, ruta: anexo[2]! }
  if (fuente === 'creg' && /^docs\/[\w.-]+$/.test(valor)) return { fuente, ruta: valor }
  if (fuente === 'dian' && /^(?!.*\.\.)\w[\w./-]*$/.test(valor)) return { fuente, link: valor }
  if (fuente === 'senado' && /^[a-z0-9_]+$/i.test(valor)) return { fuente, archivo: valor }
  if (fuente === 'sectorial') {
    const [entidad, ...url] = valor.split(':')
    if (entidad && url.length) return { fuente, entidad, url: url.join(':') }
  }
  throw new ArgumentoInvalidoError(
    `ref "${texto}" no tiene una forma válida. Formas: gestor:<id>, gestor_anexo:<id>:documentos/<archivo>.pdf, suin:<id>, creg:docs/<archivo>.htm, dian:<archivo>.htm, senado:<archivo>, sectorial:<entidad>:<url>. Copia la ref tal como la devuelve norma.`,
  )
}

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
  /** La fuente oculta datos personales de este texto: su fichero original no se entrega. */
  readonly censurada?: true
  /** El enlace sirve un fichero (Word, Excel, ZIP) aunque su ruta no lleve extensión. */
  readonly urlFichero?: string
  /** El fichero publicado cuando no se baja por un enlace. */
  readonly original?: () => Promise<Buffer>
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
