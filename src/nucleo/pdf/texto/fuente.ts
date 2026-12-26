import type { DocumentoPdf } from '../documento.ts'
import { PdfIlegibleError } from '../errores.ts'
import { Flujo, numeroDe, type Diccionario, type Objeto } from '../tipos.ts'
import { leerToUnicode } from './cmap.ts'
import { matrizO, type Matriz } from './matriz.ts'
import { categoriaDe, tablaDeCodificacion, unicodeDeGlifo, type Categoria } from './tablas.ts'

const ANCHO_MEDIO = 500
const ANCHO_COMPUESTO = 1000
const MAXIMO_TRAMO = 0x10000
const MATRIZ_DE_FUENTE: Matriz = [0.001, 0, 0, 0.001, 0, 0]

type Glifo = { readonly codigo: number; readonly unicode: string | undefined; readonly ancho: number; readonly categoria: Categoria }
export type FuentePdf = { readonly vertical: boolean; readonly escala: number; readonly glifos: (bytes: Uint8Array) => ReadonlyArray<Glifo> }
type Codificacion = { readonly unicode: (codigo: number) => string | undefined; readonly longitud: number; readonly ancho: (codigo: number) => number }

function diferenciasDe(items: ReadonlyArray<Objeto>): ReadonlyMap<number, string> {
  const mapa = new Map<number, string>()
  let codigo = 0
  for (const item of items) {
    if (typeof item === 'number') codigo = item
    else if (typeof item === 'string') mapa.set(codigo++, item)
  }
  return mapa
}

const anchosDesde = (primero: number, items: ReadonlyArray<Objeto>): Array<[number, number]> => items.flatMap((x, i) => (typeof x === 'number' ? [[primero + i, x]] : []))

function anchosSimples(doc: DocumentoPdf, dict: Diccionario): Codificacion['ancho'] {
  const anchos = new Map(anchosDesde(doc.numero(dict, 'FirstChar') ?? 0, doc.arreglo(dict, 'Widths')))
  const defecto = doc.numero(doc.dict(dict.get('FontDescriptor')), 'MissingWidth') ?? (anchos.size ? 0 : ANCHO_MEDIO)
  return (codigo) => anchos.get(codigo) ?? defecto
}

// /W mezcla «primero [anchos…]» y «primero último ancho».
function anchosCompuestos(doc: DocumentoPdf, dict: Diccionario | undefined): Codificacion['ancho'] {
  const anchos = new Map<number, number>()
  const w = doc.arreglo(dict, 'W')
  for (let i = 0; i < w.length; ) {
    const [primero, siguiente, ancho] = w.slice(i, i + 3)
    if (typeof primero !== 'number') break
    if (Array.isArray(siguiente)) {
      for (const [codigo, x] of anchosDesde(primero, siguiente)) anchos.set(codigo, x)
      i += 2
    } else {
      const ultimo = numeroDe(siguiente)
      if (ultimo === undefined || typeof ancho !== 'number') break
      for (let c = primero; c <= ultimo && c - primero < MAXIMO_TRAMO; c++) anchos.set(c, ancho)
      i += 3
    }
  }
  const defecto = doc.numero(dict, 'DW') ?? ANCHO_COMPUESTO
  return (codigo) => anchos.get(codigo) ?? defecto
}

function codificacionDe(doc: DocumentoPdf, dict: Diccionario): Codificacion {
  const flujo = doc.resolver(dict.get('ToUnicode'))
  const mapa = flujo instanceof Flujo ? leerToUnicode(doc.datosDe(flujo)) : undefined
  const nombre = doc.nombre(dict, 'Encoding')
  if (doc.nombre(dict, 'Subtype') === 'Type0') {
    if (!mapa && nombre !== 'Identity-H' && nombre !== 'Identity-V') {
      throw new PdfIlegibleError(`la fuente Type0 usa la codificación «${nombre ?? '(sin nombre)'}» y no trae /ToUnicode: no se puede saber qué letra es cada código`)
    }
    return { longitud: mapa?.longitud ?? 2, unicode: (c) => mapa?.unicode(c), ancho: anchosCompuestos(doc, doc.dict(doc.arreglo(dict, 'DescendantFonts')[0])) }
  }
  const propia = doc.dict(dict.get('Encoding'))
  const diferencias = diferenciasDe(doc.arreglo(propia, 'Differences'))
  // Una TrueType sin /Encoding escribe en Windows-1252: con la tabla estándar «á» salía «Æ» y «ó» se perdía (SAMAI, medido el 2026-12-26).
  const porDefecto = !propia && doc.nombre(dict, 'Subtype') === 'TrueType' ? 'WinAnsiEncoding' : undefined
  const base = tablaDeCodificacion(nombre ?? doc.nombre(propia, 'BaseEncoding') ?? porDefecto)
  const unicode = (codigo: number): string | undefined => {
    const glifo = diferencias.get(codigo)
    return mapa?.unicode(codigo) ?? (glifo === undefined ? base.get(codigo) : unicodeDeGlifo(glifo))
  }
  return { longitud: 1, unicode, ancho: anchosSimples(doc, dict) }
}

export function cargarFuente(doc: DocumentoPdf, dict: Diccionario): FuentePdf {
  const { unicode, longitud, ancho } = codificacionDe(doc, dict)
  const conocidos = new Map<number, Glifo>()
  const glifoDe = (codigo: number): Glifo => {
    const texto = unicode(codigo)
    const glifo = { codigo, unicode: texto, ancho: ancho(codigo), categoria: categoriaDe(texto ?? '') }
    conocidos.set(codigo, glifo)
    return glifo
  }
  return {
    vertical: doc.nombre(dict, 'Subtype') === 'Type0' && doc.nombre(dict, 'Encoding') === 'Identity-V',
    escala: matrizO(doc.arreglo(dict, 'FontMatrix'), MATRIZ_DE_FUENTE)[0],
    glifos: (bytes) => {
      const glifos: Glifo[] = []
      for (let i = 0; i + longitud <= bytes.length; i += longitud) {
        let codigo = 0
        for (let k = i; k < i + longitud; k++) codigo = codigo * 256 + bytes[k]!
        glifos.push(conocidos.get(codigo) ?? glifoDe(codigo))
      }
      return glifos
    },
  }
}
