import { z } from 'zod'
import { pedirOk } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma } from '../../../nucleo/parse/json.ts'
import { textoDeFragmento } from '../../../nucleo/parse/texto.ts'
import { indiceDe } from '../indice.ts'

export const URL_ACUERDO = 'https://sidof.segob.gob.mx/dof/sidof/notas/nota/5435456'
const QUIEN = 'DOF (SIDOF), Acuerdo de la Alianza del Pacífico'
const TESTIGO = '09011199'
const NOTA = z.object({ Nota: z.union([z.object({ cadenaContenido: z.string() }), z.array(z.object({ cadenaContenido: z.string() })).min(1)]) })

const texto = z.string()
const FILA = z.object({ c: texto, n: texto, d: texto, anios: z.array(texto), tasas: z.array(texto), regla: texto })
const INDICE = z.object({ punto1: texto, filas: z.array(FILA) })
export type FilaAcuerdo = z.output<typeof FILA>
export type IndiceAcuerdo = z.output<typeof INDICE>

const celdas = (fila: string): ReadonlyArray<string> => [...fila.matchAll(/<t[dh]\b[\s\S]*?<\/t[dh]>/g)].map((m) => textoDeFragmento(m[0]))
const filasHtml = (tabla: string): ReadonlyArray<string> => [...tabla.matchAll(/<tr\b[\s\S]*?<\/tr>/g)].map((m) => m[0])

// «2016 1/», «2017» y «A partir del 1 de enero de 2030» son las columnas de año.
const anioDe = (c: string): string | undefined => /^(20\d\d)(?: ?1\/)?$|^A partir del .* (20\d\d)$/i.exec(c)?.slice(1).find(Boolean)

/** Una lista rige para Colombia salvo que su encabezado la limite a otros países. */
function rigeParaColombia(encabezado: string): boolean {
  const paises = /correspondan a (.+?)(?:, ser[áa]|$)/i.exec(encabezado)?.[1]
  return paises === undefined || paises.includes('Colombia')
}

type Contexto = { encabezado: string; anios: ReadonlyArray<string> }

// La regla es el final del encabezado, desde una palabra entera.
const finDe = (texto: string): string => (texto.length > 400 ? `…${texto.slice(-400).replace(/^\S*\s+/, '')}` : texto)

const TASA = /^\d+(?:\.\d+)?(?:\s*%\s*\+.*)?$/

function filasDeTabla(tabla: string, contexto: Contexto): ReadonlyArray<FilaAcuerdo> {
  const salida: FilaAcuerdo[] = []
  for (const fila of filasHtml(tabla)) {
    const c = celdas(fila)
    const anios = c.flatMap((x) => anioDe(x) ?? [])
    if (anios.length) contexto.anios = anios
    if (!/^\d{4}\.\d\d\.\d\d$/.test(c[0] ?? '') || !rigeParaColombia(contexto.encabezado)) continue
    // Se conservan también las celdas con tasa compuesta («7.5% +0.27 Dls por Kg de azúcar») tal como las publica el DOF.
    const numeros = c.slice(2).filter((x) => TASA.test(x))
    const completos = numeros.length === contexto.anios.length
    salida.push({ c: c[0]!.replaceAll('.', ''), n: c[0]!, d: c[1] ?? '', anios: completos ? [...contexto.anios] : [], tasas: numeros, regla: finDe(contexto.encabezado) })
  }
  return salida
}

/** El punto 1 y las listas del acuerdo que rigen para Colombia, fila por fila. */
function leerAcuerdo(html: string): IndiceAcuerdo {
  const punto1 = /1\.-\s*(Conforme[\s\S]{0,900}?presente Acuerdo\.)/.exec(textoDeFragmento(html.slice(0, 60_000)))?.[1]
  const contexto: Contexto = { encabezado: '', anios: [] }
  const filas: FilaAcuerdo[] = []
  let anterior = 0
  for (const m of html.matchAll(/<table\b[\s\S]*?<\/table>/g)) {
    const antes = textoDeFragmento(html.slice(anterior, m.index))
    anterior = m.index + m[0].length
    if (/fracci[oó]n(?:es)? arancelaria/i.test(antes)) contexto.encabezado = antes
    filas.push(...filasDeTabla(m[0], contexto))
  }
  const cafe = filas.find((f) => f.c === TESTIGO)
  if (!punto1 || !cafe?.anios.length) throw new CanarioError(`${QUIEN}: ya no se leen el punto 1 y la tasa de 0901.11.99`)
  return { punto1, filas: filas.sort((a, b) => (a.c < b.c ? -1 : 1)) }
}

async function armar(): Promise<IndiceAcuerdo> {
  const { cuerpo } = await pedirOk(QUIEN, URL_ACUERDO, { plazo: 90_000 })
  const { Nota } = jsonConForma(NOTA, cuerpo, QUIEN)
  return leerAcuerdo(Array.isArray(Nota) ? Nota[0]!.cadenaContenido : Nota.cadenaContenido)
}

// El acuerdo publicado en 2016 no cambia: se lee una vez.
export const indiceAcuerdo = (): Promise<IndiceAcuerdo> => indiceDe('mx-acuerdo-3:5435456', (x): x is IndiceAcuerdo => INDICE.safeParse(x).success, armar)
