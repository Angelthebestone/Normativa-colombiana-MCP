import { z } from 'zod'
import { pedirBytes, pedirOk } from '../../../nucleo/http/index.ts'
import { primeraHojaXlsb } from '../../../nucleo/documento/xlsb.ts'
import type { Hoja } from '../../../nucleo/documento/xlsx.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { indiceDe } from '../indice.ts'

export const PORTADA = 'https://www.snice.gob.mx/cs/avi/snice/home.html'
const QUIEN = 'SNICE (Base única LIGIE)'
// Medido el 2026-12-29: 21.083 filas; muy por debajo, el fichero llegó mal.
const MINIMO = 10_000
const TESTIGO = '09011103'

const texto = z.string()
const LINEA = z.object({ c: texto, n: texto, d: texto, igi: texto, ige: texto, um: texto, r: z.array(texto), nicos: z.number() })
const INDICE = z.object({ archivo: texto, lineas: z.array(LINEA) })
export type LineaMx = z.output<typeof LINEA>
export type IndiceMx = z.output<typeof INDICE>

const columnaDe = (cabecera: ReadonlyArray<string>, patron: RegExp): number => {
  const i = cabecera.findIndex((c) => patron.test(c))
  if (i < 0) throw new CanarioError(`${QUIEN}: falta la columna ${patron.source}`)
  return i
}

/** Las fracciones (una por código, con las regulaciones que marca «Sí») y cuántos NICO tiene cada una. */
export function lineasDeBase(hoja: Hoja): ReadonlyArray<LineaMx> {
  const inicio = hoja.findIndex((f) => f.includes('Fracción arancelaria'))
  const cabecera = hoja[inicio]
  if (!cabecera) throw new CanarioError(`${QUIEN}: no está la fila de cabeceras`)
  const [fraccion, nico, descripcion, umt, igi, ige] = [/^Fracción arancelaria$/, /^NICO$/, /^Descripción$/, /^UMT$/, /^IGI$/, /^IGE$/].map((p) => columnaDe(cabecera, p))
  const regulaciones = columnaDe(hoja[inicio - 1] ?? [], /^Regulaciones y restricciones no arancelarias/)
  const porCodigo = new Map<string, LineaMx>()
  for (const f of hoja.slice(inicio + 1)) {
    const codigo = f[fraccion!] ?? ''
    if (!/^\d{4}\.\d\d\.\d\d$/.test(codigo)) continue
    const c = codigo.replaceAll('.', '')
    const previa = porCodigo.get(c)
    if (previa) {
      if (f[nico!]) previa.nicos += 1
      continue
    }
    const r = cabecera.flatMap((nombre, i) => (i >= regulaciones && /^S[ií]$/i.test(f[i] ?? '') ? [nombre] : []))
    porCodigo.set(c, { c, n: codigo, d: f[descripcion!] ?? '', igi: f[igi!] ?? '', ige: f[ige!] ?? '', um: f[umt!] ?? '', r, nicos: 0 })
  }
  return [...porCodigo.values()].sort((a, b) => (a.c < b.c ? -1 : 1))
}

async function urlDeBase(): Promise<string> {
  const { cuerpo } = await pedirOk(QUIEN, PORTADA)
  const url = /href="(https:\/\/www\.snice\.gob\.mx\/[^"]*BASEUNICA-LIGIE_[^"]*\.xlsb)"/.exec(cuerpo)?.[1]
  if (!url) throw new CanarioError(`${QUIEN}: la portada ya no enlaza la Base única`)
  return url
}

async function armar(url: string): Promise<IndiceMx> {
  const { status, datos } = await pedirBytes(url, { accept: '*/*', efimero: true })
  if (status !== 200) throw new Error(`${QUIEN} respondió ${status} al pedir la Base única.`)
  const lineas = lineasDeBase(await primeraHojaXlsb(datos, QUIEN))
  if (lineas.length < MINIMO / 2 || !lineas.some((l) => l.c === TESTIGO)) throw new CanarioError(`${QUIEN}: solo ${lineas.length} fracciones`)
  return { archivo: url.split('/').pop()!, lineas: [...lineas] }
}

export async function indiceBase(): Promise<IndiceMx> {
  const url = await urlDeBase()
  return indiceDe(`mx-base:${url}`, (x): x is IndiceMx => INDICE.safeParse(x).success, () => armar(url))
}
