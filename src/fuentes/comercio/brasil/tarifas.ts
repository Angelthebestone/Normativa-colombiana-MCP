import { z } from 'zod'
import type { Hoja } from '../../../nucleo/documento/xlsx.ts'
import { pedirOk } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { fechaDeExcel, hojas, hoy, indiceDeFichero, soloDigitos } from './fichero.ts'

export const PAGINA_GECEX = 'https://www.gov.br/mdic/pt-br/assuntos/camex/se-camex/strat/tarifas/vigentes'
export const URL_TIPI = 'https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/legislacao/documentos-e-arquivos/tipi.xlsx'
const QUIEN = 'MDIC/Camex (anexos da Resolução Gecex 272)'

const texto = z.string()
const FILA = z.object({ c: texto, anexo: texto, tasa: texto, ex: texto, cota: texto, desde: texto, hasta: texto, acto: texto })
const INDICE = z.object({ archivo: texto, actualizado: z.record(texto, texto), filas: z.array(FILA) })
export type FilaGecex = z.output<typeof FILA>
export type IndiceGecex = z.output<typeof INDICE>

// Nombre de la columna de la tasa en cada anexo (hoja), por orden de preferencia.
const COLUMNA_TASA = [/^Alíquota aplicada/i, /^Alíquota \(%\)/i, /^TEC \(%\)/i, /^Alíquota/i]

type Columnas = Readonly<Record<'tasa' | 'ex' | 'cota' | 'desde' | 'hasta' | 'acto', number>>

function columnasDe(cabecera: ReadonlyArray<string>): Columnas | undefined {
  const buscar = (patrones: ReadonlyArray<RegExp>): number => {
    for (const p of patrones) {
      const i = cabecera.findIndex((c) => p.test(c))
      if (i >= 0) return i
    }
    return -1
  }
  const tasa = buscar(COLUMNA_TASA)
  if (tasa < 0) return undefined
  return { tasa, ex: buscar([/^N[º°] ?Ex$/i]), cota: buscar([/^Quota$/i]), desde: buscar([/Início/i]), hasta: buscar([/Término/i]), acto: buscar([/^Ato/i, /^Fundamenta/i]) }
}

// El anexo I (TEC) no lleva fila de cabecera: NCM, descripción, alícuota.
const SIN_CABECERA: Columnas = { tasa: 2, ex: -1, cota: -1, desde: -1, hasta: -1, acto: -1 }

function filasDe(hoja: Hoja, anexo: string): ReadonlyArray<FilaGecex> {
  const cabecera = hoja.find((f) => f[0] === 'NCM')
  const columnas = cabecera ? columnasDe(cabecera) : anexo === 'I' ? SIN_CABECERA : undefined
  if (!columnas) return []
  const celda = (f: ReadonlyArray<string>, i: number): string => (i < 0 ? '' : (f[i] ?? ''))
  return hoja
    .filter((f) => /^\d{4}\.\d\d\.\d\d$/.test(f[0] ?? '') && celda(f, columnas.tasa) !== '')
    .map((f) => ({
      c: soloDigitos(f[0]!),
      anexo,
      tasa: celda(f, columnas.tasa),
      ex: celda(f, columnas.ex),
      cota: celda(f, columnas.cota),
      desde: fechaDeExcel(celda(f, columnas.desde)),
      hasta: fechaDeExcel(celda(f, columnas.hasta)),
      acto: celda(f, columnas.acto),
    }))
}

const anexoDe = (hoja: Hoja): string | undefined => /ANEXO\s+([IVX]+)\b/i.exec(hoja[0]?.[0] ?? '')?.[1]?.toUpperCase()

/** La URL del libro de anexos que publica la página de tarifas vigentes. */
export async function urlDeGecex(): Promise<string> {
  const { cuerpo } = await pedirOk(QUIEN, PAGINA_GECEX)
  const url = /href="(https:\/\/www\.gov\.br\/[^"]*anexos[^"]*gecex[^"]*\.xlsx)"/i.exec(cuerpo)?.[1]
  if (!url) throw new CanarioError(`${QUIEN}: la página de tarifas vigentes ya no enlaza el libro de anexos`)
  return url
}

async function armar(url: string): Promise<IndiceGecex> {
  const libro = await hojas(url)
  const actualizado: Record<string, string> = {}
  const filas: FilaGecex[] = []
  for (const hoja of libro) {
    const anexo = anexoDe(hoja)
    if (!anexo || anexo === 'III') continue
    actualizado[anexo] = (hoja[1]?.[0] ?? '').replace(/^\*\s*/, '')
    filas.push(...filasDe(hoja, anexo))
  }
  if (!filas.some((f) => f.anexo === 'I') || !filas.some((f) => f.anexo === 'II')) throw new CanarioError(`${QUIEN}: el libro ya no trae los anexos I (TEC) y II`)
  return { archivo: url.split('/').pop()!, actualizado, filas: filas.sort((a, b) => (a.c < b.c ? -1 : a.c > b.c ? 1 : 0)) }
}

export async function indiceGecex(): Promise<IndiceGecex> {
  const url = await urlDeGecex()
  return indiceDeFichero(`br-gecex:${url}`, INDICE, () => armar(url))
}

const IPI = z.object({ filas: z.array(z.object({ c: texto, ex: texto, tasa: texto })) })

async function armarIpi(): Promise<z.output<typeof IPI>> {
  const [tabla = []] = await hojas(URL_TIPI)
  const filas = tabla.filter((f) => /^\d{4}\.\d\d\.\d\d$/.test(f[0] ?? '')).map((f) => ({ c: soloDigitos(f[0]!), ex: f[1] ?? '', tasa: f[3] ?? '' }))
  if (!filas.some((f) => f.c === '09011110')) throw new CanarioError('Receita Federal: la TIPI ya no trae la NCM 0901.11.10')
  return { filas: filas.sort((a, b) => (a.c < b.c ? -1 : a.c > b.c ? 1 : 0)) }
}

export const indiceTipi = () => indiceDeFichero(`br-tipi:${hoy()}`, IPI, armarIpi)
