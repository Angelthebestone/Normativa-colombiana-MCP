/** Los objetos de un PDF con los tipos de JavaScript: un nombre es un `string`, una cadena son bytes y un diccionario, un `Map`. */
export type Objeto = null | boolean | number | string | Uint8Array | Referencia | Flujo | ReadonlyArray<Objeto> | Diccionario
export type Diccionario = ReadonlyMap<string, Objeto>

export class Referencia {
  readonly num: number
  constructor(num: number) {
    this.num = num
  }
}

export class Flujo {
  readonly dict: Diccionario
  readonly crudo: Uint8Array
  readonly num: number
  readonly gen: number
  constructor(dict: Diccionario, crudo: Uint8Array, num: number, gen: number) {
    this.dict = dict
    this.crudo = crudo
    this.num = num
    this.gen = gen
  }
}

export const arregloDe = (o: Objeto | undefined): ReadonlyArray<Objeto> => (Array.isArray(o) ? o : [])
export const nombreDe = (o: Objeto | undefined): string | undefined => (typeof o === 'string' ? o : undefined)
export const numeroDe = (o: Objeto | undefined): number | undefined => (typeof o === 'number' && Number.isFinite(o) ? o : undefined)
export const bytesDe = (o: Objeto | undefined): Uint8Array | undefined => (o instanceof Uint8Array ? o : undefined)
export const dictDe = (o: Objeto | undefined): Diccionario | undefined => (o instanceof Flujo ? o.dict : o instanceof Map ? o : undefined)

export const numeroEn = (d: Diccionario | undefined, clave: string, defecto: number): number => numeroDe(d?.get(clave)) ?? defecto

/** Los filtros de un flujo y sus parámetros, con `resolver` para los que vienen por referencia. */
export function filtrosDe(d: Diccionario, resolver: (o: Objeto | undefined) => Objeto): { readonly nombres: ReadonlyArray<string>; readonly parms: ReadonlyArray<Diccionario | undefined> } {
  const [filtro, parms] = [resolver(d.get('Filter')), resolver(d.get('DecodeParms'))]
  return {
    nombres: typeof filtro === 'string' ? [filtro] : arregloDe(filtro).filter((x) => typeof x === 'string'),
    parms: parms instanceof Map ? [parms] : arregloDe(parms).map((x) => dictDe(resolver(x))),
  }
}

export class PdfIlegibleError extends Error {
  constructor(motivo: string) {
    super(`No se pudo leer el PDF: ${motivo}`)
    this.name = 'PdfIlegibleError'
  }
}

export class PdfProtegidoError extends Error {
  constructor() {
    super(
      'Este PDF está cifrado y no abre con contraseña de usuario vacía: hace falta la contraseña del documento. No es que no tenga texto: es que no se puede descifrar sin ella.',
    )
    this.name = 'PdfProtegidoError'
  }
}

export class ImagenNoSoportadaError extends Error {
  constructor(motivo: string) {
    super(motivo)
    this.name = 'ImagenNoSoportadaError'
  }
}
