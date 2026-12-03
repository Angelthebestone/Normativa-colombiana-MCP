import { ArgumentoInvalidoError } from './parse/errores.ts'

export type ConsultaNorma = {
  readonly tipo?: string
  readonly numero?: string
  readonly anio?: string
  readonly institucion?: string
  readonly palabras?: string
}

/** La unión impide pedir a la CREG con el id del Gestor. */
export type Ref =
  | { readonly fuente: 'gestor'; readonly id: string }
  | { readonly fuente: 'suin'; readonly id: string }
  | { readonly fuente: 'creg'; readonly ruta: string }
  | { readonly fuente: 'dian'; readonly link: string }
  | { readonly fuente: 'sectorial'; readonly entidad: string; readonly url: string }

export type Identidad = { readonly tipo: string; readonly numero: string; readonly anio: string }

export type Hallazgo = {
  readonly ref: Ref
  readonly titulo: string
  readonly resumen: string
  readonly url: string
  readonly estado?: string
  readonly identidad?: Identidad
  /** Texto donde la fuente nombra a quien expidió la norma. */
  readonly emisor?: string
}

/** `gestor:14861`, `creg:docs/x.htm`: la forma que viaja al agente. */
export function refATexto(ref: Ref): string {
  switch (ref.fuente) {
    case 'gestor':
    case 'suin':
      return `${ref.fuente}:${ref.id}`
    case 'creg':
      return `creg:${ref.ruta}`
    case 'dian':
      return `dian:${ref.link}`
    case 'sectorial':
      return `sectorial:${ref.entidad}:${ref.url}`
    default: {
      const imposible: never = ref
      return imposible
    }
  }
}

export function refDeTexto(texto: string): Ref {
  const [fuente, ...resto] = texto.trim().split(':')
  const valor = resto.join(':')
  if (fuente === 'gestor' && /^\d+$/.test(valor)) return { fuente, id: valor }
  if (fuente === 'suin' && /^\d+$/.test(valor)) return { fuente, id: valor }
  if (fuente === 'creg' && /^docs\/[\w.-]+$/.test(valor)) return { fuente, ruta: valor }
  if (fuente === 'dian' && /^(?!.*\.\.)\w[\w./-]*$/.test(valor)) return { fuente, link: valor }
  if (fuente === 'sectorial') {
    const [entidad, ...url] = valor.split(':')
    if (entidad && url.length) return { fuente, entidad, url: url.join(':') }
  }
  throw new ArgumentoInvalidoError(
    `ref "${texto}" no tiene una forma válida. Formas: gestor:<id>, suin:<id>, creg:docs/<archivo>.htm, ` +
      `dian:<archivo>.htm, sectorial:<entidad>:<url>. Copia la ref tal como la devuelve buscar_normas.`,
  )
}
