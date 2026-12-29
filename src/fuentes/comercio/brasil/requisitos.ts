import { z } from 'zod'
import { pedirOk } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { recortado } from '../../../nucleo/parse/texto.ts'
import type { Linea } from '../tipos.ts'
import { casaCon, hojas, hoy, indiceDeFichero, soloDigitos } from './fichero.ts'

const BASE = 'https://www.gov.br/siscomex/pt-br/informacoes/tratamento-administrativos/tratamento-administrativo-na-importacao'
export const URL_LI = `${BASE}/ta-imp-anuenteweb.xlsx`

const ENLACE_LPCO = /href="(https:\/\/www\.gov\.br\/siscomex\/[^"]*compilado_ta_anuente_(\d{4})\.xlsx)"/g

/** El libro de LPCO del año más reciente que enlaza la página de tratamiento administrativo. */
async function urlDeLpco(): Promise<string> {
  const { cuerpo } = await pedirOk('Siscomex', BASE)
  const [ultimo] = [...cuerpo.matchAll(ENLACE_LPCO)].sort((a, b) => Number(b[2]) - Number(a[2]))
  if (!ultimo) throw new CanarioError('Siscomex: la página de tratamiento administrativo ya no enlaza el libro de LPCO')
  return ultimo[1]!
}

const texto = z.string()
const LI = z.object({ n: texto, d: texto, tratamiento: texto, excepcion: texto, organo: texto, regimen: texto, destaque: texto })
const LPCO = z.object({ reglas: z.array(texto), organo: texto, condicion: texto, fundamento: texto, control: texto, tipo: texto })
// `porDescripcion` es el órgano de cada fila del libro que no trae código y no se puede cruzar.
const INDICE = z.object({ li: z.array(LI), lpco: z.array(LPCO), porDescripcion: z.array(texto) })

const OCHO_DIGITOS = /\b\d{4}\.?\d{2}\.?\d{2}\b/g
const CODIGO_DE_LISTA = /\b\d{2}(?:\d{2}(?:\.?\d{2}){0,2}|\d{3}|\d{5})?\b/g

const ACUERDO = /\b(?:AAPCE|APTR|ACE)\b[\s.-]*(?:n[ºo.]*\s*)?\d+/gi

// Capítulos y partidas solo valen detrás de «NCM»: fuera, un número es un acuerdo («Cota AAPCE 41 - Suriname»).
function codigosDe(condicion: string): ReadonlyArray<string> {
  const dicha = condicion.replace(ACUERDO, '')
  const desde = dicha.indexOf('NCM')
  const hallados = desde < 0 ? dicha.matchAll(OCHO_DIGITOS) : dicha.slice(desde).matchAll(CODIGO_DE_LISTA)
  return [...hallados].map((m) => soloDigitos(m[0]))
}

async function armar(urlLpco: string): Promise<z.output<typeof INDICE>> {
  const libroLi = await hojas(URL_LI)
  const listado = libroLi.find((h) => h[0]?.[0] === 'NCM' && h[0]?.includes('Anuente'))
  if (!listado) throw new CanarioError('Siscomex: el libro de anuentes ya no trae la hoja con las columnas NCM y Anuente')
  const li = listado.slice(1).filter((f) => /^\d/.test(f[0] ?? '')).map((f) => ({ n: soloDigitos(f[0]!), d: f[1] ?? '', destaque: f[6] ?? '', tratamiento: f[7] ?? '', excepcion: f[8] ?? '', organo: f[9] ?? '', regimen: f[10] ?? '' }))
  const [libroLpco = []] = await hojas(urlLpco)
  const cabecera = libroLpco.findIndex((f) => /^.RG.O$/.test(f[0] ?? ''))
  if (cabecera < 0) throw new CanarioError('Siscomex: el libro de LPCO ya no trae la cabecera ÓRGÃO')
  const filas = libroLpco.slice(cabecera + 1).filter((f) => f[0]).map((f) => ({ reglas: [...codigosDe(f[1] ?? '')], organo: f[0]!, condicion: f[1] ?? '', fundamento: f[2] ?? '', control: f[3] ?? '', tipo: f[4] ?? '' }))
  const lpco = filas.filter((f) => f.reglas.length)
  if (!li.length || !lpco.length) throw new CanarioError('Siscomex: los libros de tratamiento administrativo llegaron sin filas')
  return { li, lpco, porDescripcion: filas.filter((f) => !f.reglas.length).map((f) => f.organo) }
}

// «89 filas del libro van por descripción (ANVISA 8, ANP 4…)»: se dice para que un vacío no se lea como que no hay.
function avisoDeDescripcion(organos: ReadonlyArray<string>, total: number, enlace: string): string {
  const porOrgano = new Map<string, number>()
  for (const o of organos) porOrgano.set(o, (porOrgano.get(o) ?? 0) + 1)
  const lista = [...porOrgano].sort((a, b) => b[1] - a[1]).map(([o, n]) => `${o} ${n}`).join(', ')
  return `${organos.length} de ${total} filas del libro de LPCO describen la mercancía sin código y no se cruzan (${lista}): revísalas en ${enlace}`
}

type Requisitos = { readonly lineas: ReadonlyArray<Linea>; readonly aviso: string }

/** Los requisitos de importación que casan con la NCM o con su capítulo, partida o lista. */
export async function requisitosDe(codigo: string): Promise<Requisitos> {
  const urlLpco = await urlDeLpco()
  const { li, lpco, porDescripcion } = await indiceDeFichero(`br-ta-2:${hoy()}:${urlLpco}`, INDICE, () => armar(urlLpco))
  const porLi: Linea[] = li
    .filter((f) => casaCon(codigo, f.n))
    .map((f) => ({
      titulo: `${f.organo}: ${f.regimen || f.tratamiento} (NCM ${f.n})`,
      datos: [['Aplica a', f.tratamiento], ['Excepción', f.excepcion || undefined], ['Destaque', f.destaque || undefined], ['Sistema', 'LI/DI (Anuente Web)']],
      enlace: URL_LI,
    }))
  const porLpco: Linea[] = lpco
    .filter((f) => f.reglas.some((r) => casaCon(codigo, r)))
    .map((f) => ({
      titulo: `${f.organo}: ${f.control}`,
      datos: [['Condición publicada', recortado(f.condicion, 400)], ['Tipo de LPCO', f.tipo || undefined], ['Fundamento', recortado(f.fundamento, 300)], ['Sistema', 'LPCO / DUIMP (Portal Único)']],
      enlace: urlLpco,
    }))
  return { lineas: [...porLi, ...porLpco], aviso: avisoDeDescripcion(porDescripcion, porDescripcion.length + lpco.length, urlLpco) }
}
