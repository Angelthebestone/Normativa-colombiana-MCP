import { ArgumentoInvalidoError } from '../parse/errores.ts'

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

// La ruta es relativa a la base del Gestor y solo de archivos de `documentos/`: sin `..` ni subcarpetas (medido el 2026-12-06 en el Decreto 1625/2016).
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
    `ref "${texto}" no tiene una forma válida. Formas: gestor:<id>, gestor_anexo:<id>:documentos/<archivo>.pdf, suin:<id>, creg:docs/<archivo>.htm, ` +
      `dian:<archivo>.htm, senado:<archivo>, sectorial:<entidad>:<url>. Copia la ref tal como la devuelve norma.`,
  )
}
