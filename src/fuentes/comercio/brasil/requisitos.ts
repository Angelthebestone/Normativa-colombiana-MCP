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
const INDICE = z.object({ li: z.array(LI), lpco: z.array(LPCO) })

async function armar(urlLpco: string): Promise<z.output<typeof INDICE>> {
  const libroLi = await hojas(URL_LI)
  const listado = libroLi.find((h) => h[0]?.[0] === 'NCM' && h[0]?.includes('Anuente'))
  if (!listado) throw new CanarioError('Siscomex: el libro de anuentes ya no trae la hoja con las columnas NCM y Anuente')
  const li = listado.slice(1).filter((f) => /^\d/.test(f[0] ?? '')).map((f) => ({ n: soloDigitos(f[0]!), d: f[1] ?? '', destaque: f[6] ?? '', tratamiento: f[7] ?? '', excepcion: f[8] ?? '', organo: f[9] ?? '', regimen: f[10] ?? '' }))
  const [libroLpco = []] = await hojas(urlLpco)
  const lpco = libroLpco.flatMap((f) => {
    // Las reglas vienen como capítulos, partidas o listas de NCM dentro de la celda de condiciones.
    const reglas = [...(f[1] ?? '').matchAll(/\b\d{2}(?:\d{2}(?:\.?\d{2}){0,2})?\b/g)].map((m) => soloDigitos(m[0]))
    return f[0] && reglas.length ? [{ reglas, organo: f[0], condicion: f[1] ?? '', fundamento: f[2] ?? '', control: f[3] ?? '', tipo: f[4] ?? '' }] : []
  })
  if (!li.length || !lpco.length) throw new CanarioError('Siscomex: los libros de tratamiento administrativo llegaron sin filas')
  return { li, lpco }
}

/** Los requisitos de importación que casan con la NCM o con su capítulo, partida o lista. */
export async function requisitosDe(codigo: string): Promise<ReadonlyArray<Linea>> {
  const urlLpco = await urlDeLpco()
  const { li, lpco } = await indiceDeFichero(`br-ta:${hoy()}:${urlLpco}`, INDICE, () => armar(urlLpco))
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
  return [...porLi, ...porLpco]
}
