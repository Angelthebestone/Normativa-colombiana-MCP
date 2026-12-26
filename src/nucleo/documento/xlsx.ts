import { CanarioError } from '../parse/errores.ts'
import { colapsarEspacios, decodificarEntidades } from '../parse/texto.ts'
import { entradasZip, leerEntradaZip } from './zip.ts'

/** Las filas con algún texto de una hoja; cada celda queda en la posición de su columna (A = 0). */
export type Hoja = ReadonlyArray<ReadonlyArray<string>>

const deExcel = (s: string): string => decodificarEntidades(s).replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))

const textosCompartidos = (xml: string): string[] =>
  [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((si) => colapsarEspacios([...si[1]!.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => deExcel(t[1]!)).join('')))

const columnaDe = (atributos: string): number | undefined => {
  const letras = /\br="([A-Z]+)\d+"/.exec(atributos)?.[1]
  return letras ? [...letras].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : undefined
}

// O(celdas): cada fila se recorre una sola vez.
function filasDeHoja(xml: string, compartidos: ReadonlyArray<string>): Hoja {
  return [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].flatMap(([, contenido = '']) => {
    const fila: string[] = []
    let siguiente = 0
    for (const [, atributos = '', dentro = ''] of contenido.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const columna = columnaDe(atributos) ?? siguiente
      siguiente = columna + 1
      const valor = (/<v>([\s\S]*?)<\/v>/.exec(dentro) ?? /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/.exec(dentro))?.[1] ?? ''
      const texto = colapsarEspacios(dentro && /\bt="s"/.test(atributos) ? (compartidos[Number(valor)] ?? '') : deExcel(valor))
      if (texto) fila[columna] = texto
    }
    return fila.length ? [Array.from(fila, (celda) => celda ?? '')] : []
  })
}

/** Las hojas de un .xlsx en orden. Ejemplo: `(await hojasXlsx(datos, 'Gaceta SIPI'))[0]?.[0]`. */
export async function hojasXlsx(datos: Buffer, que: string): Promise<ReadonlyArray<Hoja>> {
  try {
    const entradas = entradasZip(datos)
    const xmlDe = async (nombre: string): Promise<string> => new TextDecoder().decode(await leerEntradaZip(datos, entradas.get(nombre)!))
    const compartidos = entradas.has('xl/sharedStrings.xml') ? textosCompartidos(await xmlDe('xl/sharedStrings.xml')) : []
    const hojas = [...entradas.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()
    return await Promise.all(hojas.map(async (h) => filasDeHoja(await xmlDe(h), compartidos)))
  } catch (e) {
    throw new CanarioError(`${que} no se pudo leer como .xlsx: ${(e as Error).message}`)
  }
}
