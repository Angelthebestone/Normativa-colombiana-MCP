/**
 * Páginas escaneadas: la imagen que cubre la página se devuelve al modelo como
 * imagen MCP para que la lea él. /DCTDecode viaja tal cual (el JPEG que sirvió
 * el portal); /CCITTFaxDecode se descodifica con `filtros/ccitt.ts` y se
 * empaqueta como PNG de 1 bit. JBIG2 y JPX no se soportan y se dice.
 */
import type { DocumentoPdf, PaginaPdf } from './documento.ts'
import { ImagenNoSoportadaError, PdfIlegibleError } from './errores.ts'
import { aplicarFiltros } from './filtros/index.ts'
import { decodificarCcitt } from './filtros/ccitt.ts'
import { pngDesdeFilas1Bit, pngGris8, pngRgb8 } from './png.ts'
import { campo, numeroEn, type PdfDiccionario, type PdfObjeto } from './tipos.ts'
import { componer, IDENTIDAD, type Matriz } from './texto/matriz.ts'
import { tokensContenido } from './texto/operadores.ts'

export type ImagenPagina = {
  readonly mimeType: 'image/png' | 'image/jpeg'
  readonly datos: Uint8Array
  readonly ancho: number
  readonly alto: number
}

export type ImagenesPagina = {
  readonly imagenes: ReadonlyArray<ImagenPagina>
  readonly cubierta: boolean
  readonly noSoportadas: ReadonlyArray<string>
}

/** Medido el 2026-12-04: la página escaneada es una sola imagen que ocupa el 99 % del área. */
const COBERTURA_MINIMA = 0.6
const MAXIMO_IMAGENES = 3
const MAXIMO_PROFUNDIDAD = 4

type Dibujo = { readonly dict: PdfDiccionario; readonly num: number; readonly area: number }

const areaDeCaja = (caja: readonly [number, number, number, number]): number =>
  Math.abs((caja[2] - caja[0]) * (caja[3] - caja[1]))

function cajaImagen(ctm: Matriz): readonly [number, number, number, number] {
  // El XObject se dibuja en el cuadrado unitario transformado por la CTM.
  const esquinas: ReadonlyArray<readonly [number, number]> = [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ]
  const puntos = esquinas.map(
    ([x, y]) =>
      [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]] as const,
  )
  const xs = puntos.map((p) => p[0])
  const ys = puntos.map((p) => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

const matrizDe = (doc: DocumentoPdf, dict: PdfDiccionario): Matriz => {
  const m = doc.resolver(campo(dict, 'Matrix') ?? { clase: 'nulo' })
  const valores = m.clase === 'arreglo' ? m.items.map((x) => (x.clase === 'numero' ? x.valor : 0)) : []
  if (valores.length < 6) return IDENTIDAD
  return [valores[0] ?? 1, valores[1] ?? 0, valores[2] ?? 0, valores[3] ?? 1, valores[4] ?? 0, valores[5] ?? 0]
}

function dibujosDe(
  doc: DocumentoPdf,
  datos: Uint8Array,
  recursos: PdfDiccionario | undefined,
  ctmInicial: Matriz,
  profundidad: number,
): Dibujo[] {
  const salida: Dibujo[] = []
  if (profundidad > MAXIMO_PROFUNDIDAD) return salida
  const pila: Matriz[] = []
  let ctm = ctmInicial
  let operandos: PdfObjeto[] = []
  for (const token of tokensContenido(datos)) {
    if (token.tipo === 'operando') {
      operandos.push(token.valor)
      continue
    }
    const op = token.valor
    const numero = (i: number): number => {
      const v = operandos[i]
      return v?.clase === 'numero' ? v.valor : 0
    }
    if (op === 'q') pila.push(ctm)
    else if (op === 'Q') ctm = pila.pop() ?? ctmInicial
    else if (op === 'cm') ctm = componer(ctm, [numero(0), numero(1), numero(2), numero(3), numero(4), numero(5)])
    else if (op === 'Do') {
      const dibujo = dibujoDe(doc, operandos, recursos, ctm, profundidad)
      if (dibujo) salida.push(...dibujo)
    }
    operandos = []
  }
  return salida
}

/** Lo que dibuja un `Do`: la imagen tal cual o el contenido del formulario, un nivel más abajo. */
function dibujoDe(
  doc: DocumentoPdf,
  operandos: ReadonlyArray<PdfObjeto>,
  recursos: PdfDiccionario | undefined,
  ctm: Matriz,
  profundidad: number,
): Dibujo[] | undefined {
  const nombre = operandos[0]?.clase === 'nombre' ? operandos[0].valor : ''
  const xobjetos = recursos ? doc.dictDe(campo(recursos, 'XObject')) : undefined
  const ref = xobjetos ? campo(xobjetos, nombre) : undefined
  if (ref === undefined) return undefined
  const obj = doc.resolver(ref)
  if (obj.clase !== 'flujo') return undefined
  const subtipo = doc.nombre(obj.dict, 'Subtype')
  if (subtipo === 'Image') return [{ dict: obj.dict, num: obj.num, area: areaDeCaja(cajaImagen(ctm)) }]
  if (subtipo !== 'Form') return undefined
  const propios = doc.dictDe(campo(obj.dict, 'Resources')) ?? recursos
  const dentro = componer(ctm, matrizDe(doc, obj.dict))
  return dibujosDe(doc, doc.flujo(obj.num), propios, dentro, profundidad + 1)
}

const canalesDe = (doc: DocumentoPdf, dict: PdfDiccionario): 1 | 3 => {
  const espacio = doc.resolver(campo(dict, 'ColorSpace') ?? { clase: 'nulo' })
  if (espacio.clase === 'nombre') return espacio.valor === 'DeviceRGB' ? 3 : 1
  if (espacio.clase === 'arreglo' && espacio.items[0]?.clase === 'nombre' && espacio.items[0].valor === 'ICCBased') {
    const perfil = doc.dictDe(espacio.items[1])
    return perfil && numeroEn(perfil, 'N', 1) === 3 ? 3 : 1
  }
  return 1
}

const esInvertida = (doc: DocumentoPdf, dict: PdfDiccionario): boolean => {
  const d = doc.resolver(campo(dict, 'Decode') ?? { clase: 'nulo' })
  if (d.clase !== 'arreglo' || d.items.length < 2) return false
  return d.items[0]?.clase === 'numero' && d.items[0].valor === 1
}

const invertir = (filas: Uint8Array): Uint8Array => filas.map((b) => b ^ 0xff)

function aImagen(doc: DocumentoPdf, dibujo: Dibujo): ImagenPagina | { readonly noSoportada: string } {
  const { dict } = dibujo
  const ancho = numeroEn(dict, 'Width', 0)
  const alto = numeroEn(dict, 'Height', 0)
  if (ancho <= 0 || alto <= 0) return { noSoportada: 'imagen sin ancho o alto' }
  const { nombres: filtros, parms } = doc.filtros(dict)
  const crudo = doc.flujoCrudo(dibujo.num).datos
  if (filtros.includes('DCTDecode') || filtros.includes('DCT')) {
    const dct = filtros.indexOf('DCTDecode') >= 0 ? filtros.indexOf('DCTDecode') : filtros.indexOf('DCT')
    if (dct !== filtros.length - 1) return { noSoportada: `DCTDecode con filtros posteriores (${filtros.join(', ')})` }
    const datos = aplicarFiltros(crudo, filtros.slice(0, dct), parms.slice(0, dct))
    return { mimeType: 'image/jpeg', datos, ancho, alto }
  }
  if (filtros.includes('CCITTFaxDecode') || filtros.includes('CCF')) {
    const p = parms[0]
    const mapa = decodificarCcitt(crudo, {
      k: p ? numeroEn(p, 'K', 0) : 0,
      columnas: p ? numeroEn(p, 'Columns', ancho) : ancho,
      filas: p ? numeroEn(p, 'Rows', alto) : alto,
      negroEs1: p ? numeroEn(p, 'BlackIs1', 0) === 1 : false,
      alinearBytes: p ? numeroEn(p, 'EncodedByteAlign', 0) === 1 : false,
    })
    return { mimeType: 'image/png', datos: pngDesdeFilas1Bit(mapa.datos, mapa.ancho, mapa.alto, mapa.porFila), ancho: mapa.ancho, alto: mapa.alto }
  }
  const jbig2 = filtros.find((f) => f === 'JBIG2Decode')
  if (jbig2) return { noSoportada: '/JBIG2Decode' }
  const jpx = filtros.find((f) => f === 'JPXDecode')
  if (jpx) return { noSoportada: '/JPXDecode' }
  if (!filtros.every((f) => f.startsWith('Flate') || f === 'Fl' || f === 'LZWDecode' || f === 'LZW' || f === 'Crypt' || f.startsWith('ASCII'))) {
    return { noSoportada: `/${filtros.join(', /')}` }
  }
  const datos = aplicarFiltros(crudo, filtros, parms)
  const bits = numeroEn(dict, 'BitsPerComponent', 8)
  const canales = canalesDe(doc, dict)
  const invertida = esInvertida(doc, dict)
  if (bits === 1) {
    const porFila = Math.ceil(ancho / 8)
    if (datos.length < porFila * alto) throw new PdfIlegibleError('la imagen de 1 bit tiene menos bytes que píxeles')
    return { mimeType: 'image/png', datos: pngDesdeFilas1Bit(datos, ancho, alto, porFila), ancho, alto }
  }
  if (bits !== 8) return { noSoportada: `imagen de ${bits} bits por componente` }
  const filas = invertida ? invertir(datos) : datos
  if (canales === 3) {
    if (filas.length < ancho * alto * 3) throw new PdfIlegibleError('la imagen RGB tiene menos bytes que píxeles')
    return { mimeType: 'image/png', datos: pngRgb8(filas, ancho, alto), ancho, alto }
  }
  if (filas.length < ancho * alto) throw new PdfIlegibleError('la imagen gris tiene menos bytes que píxeles')
  return { mimeType: 'image/png', datos: pngGris8(filas, ancho, alto), ancho, alto }
}

/** Las imágenes que ocupan la página, ya en PNG/JPEG, y las que no se pudieron leer. */
export function imagenesDePagina(doc: DocumentoPdf, pagina: PaginaPdf): ImagenesPagina {
  const contenido = doc.contenidoDePagina(pagina.dict)
  const dibujos = contenido.length ? dibujosDe(doc, contenido, pagina.recursos, IDENTIDAD, 0) : []
  const areaPagina = areaDeCaja(pagina.caja) || 1
  const candidatos = dibujos.filter((d) => d.area / areaPagina >= COBERTURA_MINIMA).slice(0, MAXIMO_IMAGENES)
  const imagenes: ImagenPagina[] = []
  const noSoportadas: string[] = []
  for (const dibujo of candidatos) {
    try {
      const r = aImagen(doc, dibujo)
      if ('noSoportada' in r) noSoportadas.push(r.noSoportada)
      else imagenes.push(r)
    } catch (e) {
      if (!(e instanceof ImagenNoSoportadaError) && !(e instanceof PdfIlegibleError)) throw e
      noSoportadas.push(e instanceof Error ? e.message : String(e))
    }
  }
  return { imagenes, cubierta: candidatos.length > 0, noSoportadas }
}
