import type { Nodo } from '../../nucleo/html/index.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, paraComparar } from '../../nucleo/parse/texto.ts'
import { BASE_GESTOR, traer } from './portal.ts'

export type DocumentoTematico = { readonly tema: string; readonly subtema: string; readonly titulo: string; readonly id: string; readonly url: string }

export type Tematica = {
  readonly declarados: number
  readonly normas: ReadonlyArray<DocumentoTematico>
  readonly conceptos: ReadonlyArray<DocumentoTematico>
  readonly jurisprudencia: number
}

const COLUMNAS = ['normas', 'conceptos', 'jurisprudencia'] as const
const LLAMADA = /info_restrictor\('([^']*)','([^']*)','([^']*)',\d+,(\d+)\)/

const documentosDe = (celda: Nodo): DocumentoTematico[] =>
  celda.find('a[onclick]').mapa((a) => {
    const [, tema = '', subtema = '', titulo = '', id] = LLAMADA.exec(a.attr('onclick') ?? '') ?? []
    if (!id) return null
    return { tema: colapsarEspacios(tema), subtema: colapsarEspacios(subtema), titulo: colapsarEspacios(titulo), id, url: `${BASE_GESTOR}/norma.php?i=${id}` }
  })

/** Las normas, conceptos y providencias que el Gestor clasifica bajo un tema. */
export async function tematica(texto: string): Promise<Tematica> {
  const pagina = cargar(await traer(`${BASE_GESTOR}/consulta-tematica.php?${new URLSearchParams({ texto })}`))
  const declarados = Number(/temas y subtemas encontrados:\s*(\d+)/i.exec(pagina.text())?.[1])
  if (!Number.isInteger(declarados)) throw new CanarioError('no aparece "Número de temas y subtemas encontrados" en la consulta temática')
  if (declarados === 0) return { declarados, normas: [], conceptos: [], jurisprudencia: 0 }
  const rotulos = pagina.find('thead').first().find('th').mapa((th) => paraComparar(colapsarEspacios(th.text())))
  const columnas = COLUMNAS.map((c) => rotulos.indexOf(c))
  if (columnas.includes(-1)) throw new CanarioError('la tabla de la consulta temática no trae las columnas Tema, Normas, Jurisprudencia y Conceptos')
  const filas = pagina.find('tr').mapa((tr) => tr.children('td')).filter((celdas) => celdas.length > Math.max(...columnas))
  if (!filas.length) throw new CanarioError(`la consulta temática anuncia ${declarados} temas y subtemas pero ninguna fila de resultados`)
  const [normas, conceptos, providencias] = columnas.map((c, i) => {
    const clave = (d: DocumentoTematico): string => (i === 2 ? d.id : `${d.tema}\0${d.subtema}\0${d.id}`)
    const unicos = new Map<string, DocumentoTematico>()
    for (const d of filas.flatMap((celdas) => documentosDe(celdas.eq(c)))) if (!unicos.has(clave(d))) unicos.set(clave(d), d)
    return [...unicos.values()]
  }) as [DocumentoTematico[], DocumentoTematico[], DocumentoTematico[]]
  if (!normas.length && !conceptos.length && !providencias.length) {
    throw new CanarioError(`la consulta temática anuncia ${declarados} temas y subtemas pero ninguna fila con id de documento`)
  }
  return { declarados, normas, conceptos, jurisprudencia: providencias.length }
}
