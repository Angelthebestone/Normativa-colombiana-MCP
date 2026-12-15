/** Lector de libros Excel (.xlsx) oficiales de la Gaceta de la Propiedad Industrial (SIPI). */
import { pedirBytes } from '../../nucleo/http/index.ts'
import { enBloquesDeLineas } from '../../nucleo/norma/documento.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { colapsarEspacios, decodificarEntidades } from '../../nucleo/parse/texto.ts'
import { exigirOrigen } from '../sectorial/adaptador.ts'
import { entradasZip, esZip, leerEntradaZip, type EntradaZip } from '../sectorial/documentos/zip.ts'
import sicGaceta from '../sectorial/propios/sic_gaceta.ts'
import { deSectorial } from './actos.ts'
import { refDe, type FuenteNorma, type Lectura } from './tipos.ts'

async function textoDeEntrada(b: Uint8Array, e: EntradaZip): Promise<string> {
  try {
    return new TextDecoder().decode(await leerEntradaZip(b, e))
  } catch (error) {
    throw new CanarioError(`el .xlsx de la Gaceta SIPI no se pudo descomprimir: ${(error as Error).message}`)
  }
}

const decodificarExcel = (s: string): string =>
  s.replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))

function textosCompartidos(xml: string): string[] {
  const salida: string[] = []
  for (const m of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    const partes = [...m[1]!.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) =>
      decodificarExcel(decodificarEntidades(t[1]!)),
    )
    salida.push(colapsarEspacios(partes.join('')))
  }
  return salida
}

const columnaDe = (attrs: string): number | undefined => {
  const ref = /\br="([A-Z]+)\d+"/.exec(attrs)?.[1]
  if (!ref) return undefined
  let n = 0
  for (const ch of ref) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

function filasDeHoja(xml: string, ss: ReadonlyArray<string>): string[] {
  const lineas: string[] = []
  for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const celdas: Array<{ col: number; texto: string }> = []
    let siguiente = 0
    for (const c of r[1]!.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1]!
      const inner = c[2] ?? ''
      const col = columnaDe(attrs) ?? siguiente
      siguiente = col + 1
      if (!inner) continue
      const esShared = /\bt="s"/.test(attrs)
      const val = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/.exec(inner)?.[1] ?? ''
      const txt = esShared ? (ss[Number(val)] ?? '') : decodificarExcel(decodificarEntidades(val))
      const limpio = colapsarEspacios(txt)
      if (limpio) celdas.push({ col, texto: limpio })
    }
    if (!celdas.length) continue
    const ultima = Math.max(...celdas.map((c) => c.col))
    const fila = Array.from({ length: ultima + 1 }, () => '')
    for (const c of celdas) fila[c.col] = c.texto
    lineas.push(fila.join(' | '))
  }
  return lineas
}

function numeroDeGaceta(url: URL): string {
  const p = url.searchParams.get('p') ?? ''
  const archivo = decodeURIComponent(p).split(/[\\/]/).pop() ?? ''
  return /^(\d{3,4})/.exec(archivo)?.[1] ?? ''
}

async function leer(urlDocumento: string): Promise<Lectura> {
  const url = exigirOrigen(sicGaceta, urlDocumento)
  const r = await pedirBytes(url.toString(), 60_000)
  if (r.status !== 200) throw new Error(`La Gaceta SIPI respondió ${r.status} al descargar ${url}.`)
  if (!esZip(r.datos)) {
    throw new CanarioError('la descarga de la Gaceta SIPI no devolvió un archivo .xlsx/ZIP válido')
  }
  let entradas: Map<string, EntradaZip>
  try {
    entradas = entradasZip(r.datos)
  } catch (error) {
    throw new CanarioError(`el .xlsx de la Gaceta SIPI no tiene un directorio ZIP válido: ${(error as Error).message}`)
  }
  const ssEntry = entradas.get('xl/sharedStrings.xml')
  const ss = ssEntry ? textosCompartidos(await textoDeEntrada(r.datos, ssEntry)) : []
  const hojas = [...entradas.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()
  if (!hojas.length) throw new CanarioError('el .xlsx de la Gaceta SIPI no contiene hojas de cálculo')
  const lineas: string[] = []
  for (const h of hojas) {
    const e = entradas.get(h)!
    lineas.push(...filasDeHoja(await textoDeEntrada(r.datos, e), ss))
  }
  const numero = numeroDeGaceta(url)
  return {
    titulo: `Gaceta de la Propiedad Industrial ${numero || 'SIPI'} (.xlsx)`,
    url: url.toString(),
    ficha: [`Hojas extraídas: ${hojas.length}`, `Filas tabulares: ${lineas.length}`],
    texto: enBloquesDeLineas(lineas),
  }
}

export const SIC_GACETA: FuenteNorma = {
  ...deSectorial(sicGaceta),
  leer: (ref) => leer(refDe(ref, 'sectorial').url),
}
