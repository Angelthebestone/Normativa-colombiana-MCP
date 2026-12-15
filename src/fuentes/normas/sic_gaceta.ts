/** Lector de libros Excel (.xlsx) oficiales de la Gaceta de la Propiedad Industrial (SIPI). */
import { inflateRaw } from 'node:zlib'
import { pedirBytes } from '../../nucleo/http/index.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { colapsarEspacios, decodificarEntidades } from '../../nucleo/parse/texto.ts'
import { exigirOrigen } from '../sectorial/adaptador.ts'
import sicGaceta from '../sectorial/propios/sic_gaceta.ts'
import { deSectorial } from './actos.ts'
import { refDe, type FuenteNorma, type Lectura } from './tipos.ts'

type EntradaZip = { readonly metodo: number; readonly comprimido: number; readonly offLocal: number }

function entradasZip(b: Uint8Array): Map<string, EntradaZip> {
  if (b.length < 22 || b[0] !== 0x50 || b[1] !== 0x4b) {
    throw new CanarioError('la descarga de la Gaceta SIPI no devolvió un archivo .xlsx/ZIP válido')
  }
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let p = -1
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      p = v.getUint32(i + 16, true)
      break
    }
  }
  if (p < 0) throw new CanarioError('el .xlsx de la Gaceta SIPI no tiene directorio central ZIP')
  const mapa = new Map<string, EntradaZip>()
  while (p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50) {
    const nlen = v.getUint16(p + 28, true)
    const elen = v.getUint16(p + 30, true)
    const clen = v.getUint16(p + 32, true)
    const nombre = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nlen))
    mapa.set(nombre, {
      metodo: v.getUint16(p + 10, true),
      comprimido: v.getUint32(p + 20, true),
      offLocal: v.getUint32(p + 42, true),
    })
    p += 46 + nlen + elen + clen
  }
  return mapa
}

function leerEntrada(b: Uint8Array, e: EntradaZip): Promise<string> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const n = v.getUint16(e.offLocal + 26, true) + v.getUint16(e.offLocal + 28, true)
  const slice = b.subarray(e.offLocal + 30 + n, e.offLocal + 30 + n + e.comprimido)
  if (e.metodo === 0) return Promise.resolve(new TextDecoder().decode(slice))
  if (e.metodo !== 8) return Promise.reject(new Error(`método ZIP ${e.metodo} no soportado en .xlsx`))
  return new Promise((ok, err) =>
    inflateRaw(slice, (er, d) => (er ? err(er) : ok(new TextDecoder().decode(d)))),
  )
}

function textosCompartidos(xml: string): string[] {
  const salida: string[] = []
  for (const m of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    const partes = [...m[1]!.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => decodificarEntidades(t[1]!))
    salida.push(colapsarEspacios(partes.join('')))
  }
  return salida
}

function filasDeHoja(xml: string, ss: ReadonlyArray<string>): string[] {
  const lineas: string[] = []
  for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const celdas: string[] = []
    for (const c of r[1]!.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = c[1]!
      const inner = c[2]!
      const esShared = /\bt="s"/.test(attrs)
      const val = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1] ?? /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/.exec(inner)?.[1] ?? ''
      const txt = esShared ? (ss[Number(val)] ?? '') : decodificarEntidades(val)
      const limpio = colapsarEspacios(txt)
      if (limpio) celdas.push(limpio)
    }
    if (celdas.length) lineas.push(celdas.join(' | '))
  }
  return lineas
}

async function leer(urlDocumento: string): Promise<Lectura> {
  const url = exigirOrigen(sicGaceta, urlDocumento).toString()
  const r = await pedirBytes(url, 60_000)
  const entradas = entradasZip(r.datos)
  const ssEntry = entradas.get('xl/sharedStrings.xml')
  const ss = ssEntry ? textosCompartidos(await leerEntrada(r.datos, ssEntry)) : []
  const hojas = [...entradas.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()
  if (!hojas.length) throw new CanarioError('el .xlsx de la Gaceta SIPI no contiene hojas de cálculo')
  const lineas: string[] = []
  for (const h of hojas) {
    const e = entradas.get(h)!
    lineas.push(...filasDeHoja(await leerEntrada(r.datos, e), ss))
  }
  const numero = /\\(\d{3,4})\\/.exec(decodeURIComponent(url))?.[1] ?? ''
  return {
    titulo: `Gaceta de la Propiedad Industrial ${numero || 'SIPI'} (.xlsx)`,
    url,
    ficha: [`Hojas extraídas: ${hojas.length}`, `Filas tabulares: ${lineas.length}`],
    texto: lineas.join('\n'),
  }
}

export const SIC_GACETA: FuenteNorma = {
  ...deSectorial(sicGaceta),
  leer: (ref) => leer(refDe(ref, 'sectorial').url),
}
