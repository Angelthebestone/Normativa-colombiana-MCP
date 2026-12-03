import { ArgumentoInvalidoError } from './parse/errores.ts'

/** Lo que el agente pide: una norma por su identidad, por palabras, o ambas. */
export type ConsultaNorma = {
  readonly tipo?: string
  readonly numero?: string
  readonly anio?: string
  readonly institucion?: string
  readonly palabras?: string
}

/**
 * Dónde vive el texto de una norma encontrada. Cada fuente exige lo suyo para
 * volver a leerla, y la unión impide pedir a la CREG con el id del Gestor.
 */
export type Ref =
  | { readonly fuente: 'gestor'; readonly id: string }
  | { readonly fuente: 'suin'; readonly id: string }
  | { readonly fuente: 'creg'; readonly ruta: string }
  | { readonly fuente: 'dian'; readonly link: string }
  | { readonly fuente: 'sectorial'; readonly entidad: string; readonly url: string }

/** Tipo, número y año de una norma, normalizados como los compara `identidad.ts`. */
export type Identidad = { readonly tipo: string; readonly numero: string; readonly anio: string }

export type Hallazgo = {
  readonly ref: Ref
  readonly titulo: string
  readonly resumen: string
  readonly url: string
  readonly estado?: string
  /** Ausente cuando la fuente no da con qué saber qué norma es. */
  readonly identidad?: Identidad
  /** Texto donde la fuente nombra a quien expidió la norma. */
  readonly emisor?: string
}

/** La forma textual de una `Ref`, la que viaja al agente: `gestor:14861`, `creg:docs/x.htm`. */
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

/** Parsea una `ref` recibida del agente. Una que no encaja dice qué formas valen. */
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
