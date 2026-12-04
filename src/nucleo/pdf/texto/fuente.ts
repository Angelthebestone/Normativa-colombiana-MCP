/**
 * Fuente de una página: cómo se parten los bytes en códigos, qué letra es cada
 * código y cuánto avanza. Simple (Type1/TrueType) y Type0/Identity-H con
 * /ToUnicode; las demás codificaciones de Type0 no se adivinan.
 */
import type { DocumentoPdf } from '../documento.ts'
import { PdfIlegibleError } from '../errores.ts'
import { campo, type PdfDiccionario, type PdfObjeto } from '../tipos.ts'
import { leerToUnicode } from './cmap.ts'
import type { Matriz } from './matriz.ts'
import { tablaDeCodificacion, unicodeDeGlifo } from './tablas.ts'

/** Medido el 2026-12-04: sin /Widths ni /MissingWidth no hay métrica y el avance medio evita saltos. */
const ANCHO_MEDIO = 500

export type FuentePdf = {
  readonly compuesta: boolean
  readonly vertical: boolean
  readonly matriz: Matriz
  readonly codigos: (bytes: Uint8Array) => ReadonlyArray<number>
  /** Texto del código, o null si la fuente no lo mapea (página ilegible, no inventada). */
  readonly unicode: (codigo: number) => string | null
  /** Avance en milésimas de em por defecto (la matriz de la fuente lo escala). */
  readonly ancho: (codigo: number) => number
}

const matrizDe = (doc: DocumentoPdf, dict: PdfDiccionario): Matriz => {
  const m = doc.resolver(campo(dict, 'FontMatrix') ?? { clase: 'nulo' })
  if (m.clase !== 'arreglo' || m.items.length < 6) return [0.001, 0, 0, 0.001, 0, 0]
  const valores = m.items.map((x) => (x.clase === 'numero' ? x.valor : 0))
  return [valores[0] ?? 0.001, valores[1] ?? 0, valores[2] ?? 0, valores[3] ?? 0.001, valores[4] ?? 0, valores[5] ?? 0]
}

function codigosDeByte(bytes: Uint8Array): ReadonlyArray<number> {
  return Array.from(bytes)
}

function codigosDeDosBytes(bytes: Uint8Array): ReadonlyArray<number> {
  const salida: number[] = []
  for (let i = 0; i + 1 < bytes.length; i += 2) salida.push(((bytes[i] ?? 0) << 8) | (bytes[i + 1] ?? 0))
  return salida
}

function codigosDe(bytesPorCodigo: number): (bytes: Uint8Array) => ReadonlyArray<number> {
  if (bytesPorCodigo === 2) return codigosDeDosBytes
  if (bytesPorCodigo === 1) return codigosDeByte
  return (bytes) => {
    const salida: number[] = []
    for (let i = 0; i + bytesPorCodigo <= bytes.length; i += bytesPorCodigo) {
      let v = 0
      for (let k = 0; k < bytesPorCodigo; k++) v = v * 256 + (bytes[i + k] ?? 0)
      salida.push(v)
    }
    return salida
  }
}

function diferenciasDe(doc: DocumentoPdf, encoding: PdfDiccionario | undefined): Map<number, string> {
  const mapa = new Map<number, string>()
  if (!encoding) return mapa
  const diferencias = doc.resolver(campo(encoding, 'Differences') ?? { clase: 'nulo' })
  if (diferencias.clase !== 'arreglo') return mapa
  let codigo = 0
  for (const item of diferencias.items) {
    if (item.clase === 'numero') codigo = item.valor
    else if (item.clase === 'nombre') {
      mapa.set(codigo, item.valor)
      codigo++
    }
  }
  return mapa
}

function anchosSimples(doc: DocumentoPdf, dict: PdfDiccionario): { anchos: Map<number, number>; porDefecto: number } {
  const anchos = new Map<number, number>()
  const primero = doc.numero(dict, 'FirstChar') ?? 0
  const lista = doc.resolver(campo(dict, 'Widths') ?? { clase: 'nulo' })
  if (lista.clase === 'arreglo') {
    lista.items.forEach((x, i) => {
      if (x.clase === 'numero') anchos.set(primero + i, x.valor)
    })
  }
  const descriptor = doc.dictDe(campo(dict, 'FontDescriptor'))
  const falta = descriptor ? doc.numero(descriptor, 'MissingWidth') : undefined
  return { anchos, porDefecto: falta ?? (anchos.size ? 0 : ANCHO_MEDIO) }
}

function anchosCompuestos(doc: DocumentoPdf, descendiente: PdfDiccionario | undefined): { anchos: Map<number, number>; porDefecto: number } {
  const anchos = new Map<number, number>()
  const porDefecto = descendiente ? (doc.numero(descendiente, 'DW') ?? 1000) : 1000
  const w = descendiente ? doc.resolver(campo(descendiente, 'W') ?? { clase: 'nulo' }) : undefined
  if (w?.clase !== 'arreglo') return { anchos, porDefecto }
  let i = 0
  while (i < w.items.length) {
    const primero = w.items[i]
    if (primero?.clase !== 'numero') break
    const siguiente = w.items[i + 1]
    if (siguiente?.clase === 'arreglo') {
      siguiente.items.forEach((x, k) => {
        if (x.clase === 'numero') anchos.set(primero.valor + k, x.valor)
      })
      i += 2
      continue
    }
    if (siguiente?.clase === 'numero' && w.items[i + 2]?.clase === 'numero') {
      const ancho = (w.items[i + 2] as { valor: number }).valor
      for (let c = primero.valor; c <= siguiente.valor && c - primero.valor < 0x10000; c++) anchos.set(c, ancho)
      i += 3
      continue
    }
    break
  }
  return { anchos, porDefecto }
}

function baseDe(doc: DocumentoPdf, codificacion: PdfObjeto | undefined): Map<number, string> {
  if (codificacion?.clase === 'nombre') return tablaDeCodificacion(codificacion.valor)
  const encoding = doc.dictDe(codificacion)
  return tablaDeCodificacion((encoding ? doc.nombre(encoding, 'BaseEncoding') : undefined) ?? 'StandardEncoding')
}

type ToUnicode = { readonly unicode: (codigo: number) => string | null; readonly longitud: number | undefined }

function decodificador(doc: DocumentoPdf, dict: PdfDiccionario): ToUnicode | null {
  const toUnicode = doc.resolver(campo(dict, 'ToUnicode') ?? { clase: 'nulo' })
  if (toUnicode.clase !== 'flujo') return null
  const { mapa, longitudOrigen, identidad } = leerToUnicode(doc.flujo(toUnicode.num))
  return {
    unicode: (codigo) => (identidad && codigo <= 0xffff ? String.fromCharCode(codigo) : (mapa.get(codigo) ?? null)),
    longitud: longitudOrigen,
  }
}

export function cargarFuente(doc: DocumentoPdf, dict: PdfDiccionario): FuentePdf {
  const subtipo = doc.nombre(dict, 'Subtype') ?? 'Type1'
  const compuesta = subtipo === 'Type0'
  const codificacion = campo(dict, 'Encoding')
  const encoding = doc.dictDe(codificacion)
  const toUnicode = decodificador(doc, dict)
  const matriz = matrizDe(doc, dict)
  const vertical = compuesta && doc.nombre(dict, 'Encoding') === 'Identity-V'

  if (compuesta) {
    const descendientes = doc.resolver(campo(dict, 'DescendantFonts') ?? { clase: 'nulo' })
    const descendiente = descendientes.clase === 'arreglo' ? doc.dictDe(descendientes.items[0]) : undefined
    const { anchos, porDefecto } = anchosCompuestos(doc, descendiente)
    const nombreEncoding = doc.nombre(dict, 'Encoding')
    const longitud = toUnicode?.longitud ?? 2
    if (!toUnicode && nombreEncoding !== 'Identity-H' && nombreEncoding !== 'Identity-V') {
      throw new PdfIlegibleError(
        `la fuente Type0 usa la codificación «${nombreEncoding ?? '(sin nombre)'}» y no trae /ToUnicode: no se puede saber qué letra es cada código`,
      )
    }
    return {
      compuesta: true,
      vertical,
      matriz,
      codigos: codigosDe(longitud),
      unicode: (codigo) => toUnicode?.unicode(codigo) ?? null,
      ancho: (codigo) => anchos.get(codigo) ?? porDefecto,
    }
  }

  const diferencias = diferenciasDe(doc, encoding)
  const base = baseDe(doc, codificacion)
  const { anchos, porDefecto } = anchosSimples(doc, dict)
  return {
    compuesta: false,
    vertical: false,
    matriz,
    codigos: codigosDeByte,
    unicode: (codigo) => {
      const propio = toUnicode?.unicode(codigo)
      if (propio !== null && propio !== undefined) return propio
      const glifo = diferencias.get(codigo)
      if (glifo !== undefined) return unicodeDeGlifo(glifo) ?? null
      return base.get(codigo) ?? null
    },
    ancho: (codigo) => anchos.get(codigo) ?? porDefecto,
  }
}
