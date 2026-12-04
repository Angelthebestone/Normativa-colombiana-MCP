/**
 * Modelo de los objetos de un PDF (ISO 32000-1, §7.3). Se parsean en la frontera
 * —el fichero que sirve el portal— y el resto del lector trabaja con estas formas.
 *
 * Los flujos llevan sus bytes crudos, tal como están en el fichero y ya
 * descifrados; decodificarlos es cosa de `filtros/` y del documento.
 */

export type PdfNulo = { readonly clase: 'nulo' }
export type PdfBooleano = { readonly clase: 'booleano'; readonly valor: boolean }
export type PdfNumero = { readonly clase: 'numero'; readonly valor: number }
export type PdfNombre = { readonly clase: 'nombre'; readonly valor: string }
export type PdfCadena = { readonly clase: 'cadena'; readonly bytes: Uint8Array }
export type PdfReferencia = { readonly clase: 'referencia'; readonly num: number; readonly gen: number }
export type PdfArreglo = { readonly clase: 'arreglo'; readonly items: ReadonlyArray<PdfObjeto> }
export type PdfDiccionario = { readonly clase: 'diccionario'; readonly campos: ReadonlyMap<string, PdfObjeto> }

export type PdfFlujo = {
  readonly clase: 'flujo'
  readonly dict: PdfDiccionario
  readonly crudo: Uint8Array
  readonly num: number
  readonly gen: number
}

export type PdfObjeto =
  | PdfNulo
  | PdfBooleano
  | PdfNumero
  | PdfNombre
  | PdfCadena
  | PdfReferencia
  | PdfArreglo
  | PdfDiccionario
  | PdfFlujo

export const NULO: PdfNulo = { clase: 'nulo' }
export const nombre = (valor: string): PdfNombre => ({ clase: 'nombre', valor })
export const numero = (valor: number): PdfNumero => ({ clase: 'numero', valor })
export const cadena = (bytes: Uint8Array): PdfCadena => ({ clase: 'cadena', bytes })
export const referencia = (num: number, gen = 0): PdfReferencia => ({ clase: 'referencia', num, gen })
export const arreglo = (items: ReadonlyArray<PdfObjeto>): PdfArreglo => ({ clase: 'arreglo', items })

export function diccionario(campos: ReadonlyMap<string, PdfObjeto>): PdfDiccionario {
  return { clase: 'diccionario', campos }
}

export function esFlujo(obj: PdfObjeto): obj is PdfFlujo {
  return obj.clase === 'flujo'
}

export function esDiccionario(obj: PdfObjeto): obj is PdfDiccionario {
  return obj.clase === 'diccionario' || obj.clase === 'flujo'
}

export function dictDe(obj: PdfObjeto | undefined): PdfDiccionario | undefined {
  if (obj === undefined) return undefined
  return obj.clase === 'flujo' ? obj.dict : obj.clase === 'diccionario' ? obj : undefined
}

export function campo(dict: PdfDiccionario | undefined, clave: string): PdfObjeto | undefined {
  return dict?.campos.get(clave)
}

export function nombreDe(obj: PdfObjeto | undefined): string | undefined {
  return obj?.clase === 'nombre' ? obj.valor : undefined
}

export function numeroDe(obj: PdfObjeto | undefined): number | undefined {
  return obj?.clase === 'numero' && Number.isFinite(obj.valor) ? obj.valor : undefined
}

export function booleanoDe(obj: PdfObjeto | undefined): boolean | undefined {
  return obj?.clase === 'booleano' ? obj.valor : undefined
}

export function arregloDe(obj: PdfObjeto | undefined): ReadonlyArray<PdfObjeto> {
  return obj?.clase === 'arreglo' ? obj.items : []
}

export function bytesDe(obj: PdfObjeto | undefined): Uint8Array | undefined {
  return obj?.clase === 'cadena' ? obj.bytes : undefined
}

export function referenciaDe(obj: PdfObjeto | undefined): PdfReferencia | undefined {
  return obj?.clase === 'referencia' ? obj : undefined
}

/** Nombre de un campo cuyo valor es un nombre, o el valor por defecto. */
export function nombreEn(dict: PdfDiccionario | undefined, clave: string, porDefecto: string): string {
  return nombreDe(campo(dict, clave)) ?? porDefecto
}

/** Número de un campo, o el valor por defecto. */
export function numeroEn(dict: PdfDiccionario | undefined, clave: string, porDefecto: number): number {
  return numeroDe(campo(dict, clave)) ?? porDefecto
}

export function booleanoEn(dict: PdfDiccionario | undefined, clave: string, porDefecto: boolean): boolean {
  return booleanoDe(campo(dict, clave)) ?? porDefecto
}

/**
 * Texto de una cadena del documento: PDFDocEncoding o UTF-16BE con BOM
 * (ISO 32000-1, §7.9.2.2). No sirve para contenido de página: ahí manda la
 * codificación de la fuente.
 */
export function textoDeCadena(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  }
  // PDFDocEncoding coincide con latin-1 en el rango imprimible que publican los portales.
  return new TextDecoder('latin1').decode(bytes)
}
