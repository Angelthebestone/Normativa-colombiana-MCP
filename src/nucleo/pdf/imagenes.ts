import { deflateSync } from 'node:zlib'
import { DocumentoPdf, type PaginaPdf } from './documento.ts'
import { ImagenNoSoportadaError, PdfIlegibleError, type Diccionario, Flujo, nombreDe, numeroEn } from './tipos.ts'
import { aplicarFiltros, decodificarCcitt } from './filtros.ts'
import { componer, IDENTIDAD, type Matriz, matrizDe, matrizO } from './texto/fuente.ts'
import { recorrerContenido, textoDePagina } from './texto/index.ts'

const FIRMA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const TIPO_COLOR = { 1: 0, 3: 2 } as const

type Imagen = { readonly filas: Uint8Array; readonly ancho: number; readonly alto: number; readonly porFila: number; readonly bits: 1 | 8; readonly canales: 1 | 3 }

const CRC = Int32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n
})

// `zlib.crc32` no existe antes de Node 20.15.
const crc32 = (bytes: Buffer): number => (bytes.reduce((c, b) => CRC[(c ^ b) & 0xff]! ^ (c >>> 8), -1) ^ -1) >>> 0

function trozo(tipo: string, datos: Uint8Array): Buffer {
  const cuerpo = Buffer.concat([Buffer.from(tipo, 'latin1'), datos])
  const marco = Buffer.alloc(8)
  marco.writeUInt32BE(datos.length, 0)
  marco.writeUInt32BE(crc32(cuerpo), 4)
  return Buffer.concat([marco.subarray(0, 4), cuerpo, marco.subarray(4)])
}

/** Un PNG a partir de sus filas de píxeles, sin filtro. */
export function pngDe({ filas, ancho, alto, porFila, bits, canales }: Imagen): Buffer {
  const cabecera = Buffer.alloc(13)
  cabecera.writeUInt32BE(ancho, 0)
  cabecera.writeUInt32BE(alto, 4)
  cabecera[8] = bits
  cabecera[9] = TIPO_COLOR[canales]
  // Cada fila va precedida de un byte de filtro, que se queda en cero.
  const crudo = Buffer.alloc((porFila + 1) * alto)
  for (let y = 0; y < alto; y++) crudo.set(filas.subarray(y * porFila, (y + 1) * porFila), y * (porFila + 1) + 1)
  return Buffer.concat([FIRMA, trozo('IHDR', cabecera), trozo('IDAT', deflateSync(crudo)), trozo('IEND', Buffer.alloc(0))])
}

export type ImagenPagina = { readonly mimeType: 'image/png' | 'image/jpeg'; readonly datos: Uint8Array }
type Dibujo = { readonly imagen: Flujo; readonly area: number }

// Una imagen que cubre menos de esta parte de la página es un sello o un logotipo, no un escaneo.
const COBERTURA_MINIMA = 0.6
const MAXIMO_IMAGENES = 3
const MAXIMO_NIVEL = 4
const FILTRO_LEGIBLE = /^(?:Flate.*|Fl|LZWDecode|LZW|Crypt|ASCII.*)$/

// El rectángulo que ocupa el cuadrado unidad donde se dibuja toda imagen.
const areaDe = ([a, b, c, d]: Matriz): number => (Math.abs(a) + Math.abs(c)) * (Math.abs(b) + Math.abs(d))

function dibujosDe(doc: DocumentoPdf, datos: Uint8Array, recursos: Diccionario | undefined, inicial: Matriz, nivel = 0): Dibujo[] {
  if (nivel > MAXIMO_NIVEL) return []
  const dibujos: Dibujo[] = []
  const pila: Matriz[] = []
  let ctm = inicial
  recorrerContenido(datos, (operador, ops) => {
    if (operador === 'q') pila.push(ctm)
    else if (operador === 'Q') ctm = pila.pop() ?? inicial
    else if (operador === 'cm') ctm = componer(ctm, matrizDe(ops))
    if (operador !== 'Do') return
    const objeto = doc.resolver(doc.dict(recursos?.get('XObject'))?.get(nombreDe(ops[0]) ?? ''))
    if (!(objeto instanceof Flujo)) return
    const subtipo = doc.nombre(objeto.dict, 'Subtype')
    if (subtipo === 'Image') dibujos.push({ imagen: objeto, area: areaDe(ctm) })
    if (subtipo !== 'Form') return
    const dentro = componer(ctm, matrizO(doc.arreglo(objeto.dict, 'Matrix'), IDENTIDAD))
    dibujos.push(...dibujosDe(doc, doc.datosDe(objeto), doc.dict(objeto.dict.get('Resources')) ?? recursos, dentro, nivel + 1))
  })
  return dibujos
}

function canalesDe(doc: DocumentoPdf, dict: Diccionario): 1 | 3 {
  const [familia, perfil] = doc.arreglo(dict, 'ColorSpace')
  const esRgb = doc.nombre(dict, 'ColorSpace') === 'DeviceRGB' || (familia === 'ICCBased' && numeroEn(doc.dict(perfil), 'N', 1) === 3)
  return esRgb ? 3 : 1
}

function deFax(crudo: Uint8Array, p: Diccionario | undefined, { ancho, alto }: { readonly ancho: number; readonly alto: number }): ImagenPagina {
  const mapa = decodificarCcitt(crudo, {
    k: numeroEn(p, 'K', 0),
    columnas: numeroEn(p, 'Columns', ancho),
    filas: numeroEn(p, 'Rows', alto),
    negroEs1: numeroEn(p, 'BlackIs1', 0) === 1,
    alinearBytes: numeroEn(p, 'EncodedByteAlign', 0) === 1,
  })
  return { mimeType: 'image/png', datos: pngDe({ ...mapa, filas: mapa.datos, bits: 1, canales: 1 }) }
}

function aImagen(doc: DocumentoPdf, imagen: Flujo): ImagenPagina {
  const { dict } = imagen
  const [ancho, alto] = [numeroEn(dict, 'Width', 0), numeroEn(dict, 'Height', 0)]
  if (ancho <= 0 || alto <= 0) throw new ImagenNoSoportadaError('imagen sin ancho o alto')
  const { nombres, parms } = doc.filtros(dict)
  const crudo = doc.crudoDe(imagen)
  const jpeg = nombres.findIndex((f) => f === 'DCTDecode' || f === 'DCT')
  if (jpeg >= 0) {
    if (jpeg < nombres.length - 1) throw new ImagenNoSoportadaError(`DCTDecode con filtros posteriores (${nombres.join(', ')})`)
    return { mimeType: 'image/jpeg', datos: aplicarFiltros(crudo, nombres.slice(0, -1), parms) }
  }
  if (nombres.includes('CCITTFaxDecode') || nombres.includes('CCF')) return deFax(crudo, parms[0], { ancho, alto })
  const ajeno = nombres.find((f) => f === 'JBIG2Decode' || f === 'JPXDecode') ?? (nombres.every((f) => FILTRO_LEGIBLE.test(f)) ? undefined : nombres.join(', /'))
  if (ajeno) throw new ImagenNoSoportadaError(`/${ajeno}`)
  const bits = numeroEn(dict, 'BitsPerComponent', 8)
  if (bits !== 1 && bits !== 8) throw new ImagenNoSoportadaError(`imagen de ${bits} bits por componente`)
  const datos = aplicarFiltros(crudo, nombres, parms)
  const canales = bits === 1 ? 1 : canalesDe(doc, dict)
  const porFila = Math.ceil((ancho * canales * bits) / 8)
  if (datos.length < porFila * alto) throw new PdfIlegibleError('la imagen tiene menos bytes que píxeles')
  const decode = doc.arreglo(dict, 'Decode')
  const filas = bits === 8 && decode.length > 1 && decode[0] === 1 ? datos.map((b) => b ^ 0xff) : datos
  return { mimeType: 'image/png', datos: pngDe({ filas, ancho, alto, porFila, bits, canales }) }
}

/** Las imágenes que cubren la página y las que no se pudieron leer, con su motivo. */
export function imagenesDePagina(doc: DocumentoPdf, pagina: PaginaPdf): { readonly imagenes: ReadonlyArray<ImagenPagina>; readonly noSoportadas: ReadonlyArray<string> } {
  const [x0, y0, x1, y1] = pagina.caja
  const minima = (Math.abs((x1 - x0) * (y1 - y0)) || 1) * COBERTURA_MINIMA
  const imagenes: ImagenPagina[] = []
  const noSoportadas: string[] = []
  for (const { imagen } of dibujosDe(doc, doc.contenidoDe(pagina), pagina.recursos, IDENTIDAD).filter((d) => d.area >= minima).slice(0, MAXIMO_IMAGENES)) {
    try {
      imagenes.push(aImagen(doc, imagen))
    } catch (e) {
      if (!(e instanceof ImagenNoSoportadaError || e instanceof PdfIlegibleError)) throw e
      noSoportadas.push(e.message)
    }
  }
  return { imagenes, noSoportadas }
}

type PaginaEscaneada = {
  readonly num: number
  readonly imagenes: ReadonlyArray<ImagenPagina>
  readonly noSoportadas: ReadonlyArray<string>
  readonly texto: string
}

export type EscaneoPdf = { readonly totalPaginas: number; readonly paginas: ReadonlyArray<PaginaEscaneada>; readonly fueraDeRango: boolean }

// Un sello de radicación o la fecha sobre la imagen no son el texto de la página.
const TEXTO_DE_SELLO = 300

/** El texto de unas páginas o, donde no lo hay o es solo un sello, sus imágenes; tras pasar `limite` caracteres no añade más. */
export function escaneoDe(bytes: Uint8Array, desde: number, { cuantas, limite }: { readonly cuantas: number; readonly limite: number }): EscaneoPdf {
  const doc = new DocumentoPdf(bytes)
  const primera = Math.max(desde, 1) - 1
  const elegidas = doc.paginas.slice(primera, primera + cuantas)
  const paginas: PaginaEscaneada[] = []
  for (let i = 0, usados = 0; i < elegidas.length && usados <= limite; i++) {
    const pagina = elegidas[i]!
    const texto = textoDePagina(doc, pagina).texto.trim()
    usados += texto.length
    paginas.push({ num: pagina.num, texto, ...(texto.length > TEXTO_DE_SELLO ? { imagenes: [], noSoportadas: [] } : imagenesDePagina(doc, pagina)) })
  }
  return { totalPaginas: doc.paginas.length, paginas, fueraDeRango: !elegidas.length }
}
