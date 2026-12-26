import { Memoria, TTL_BUSQUEDA_MS } from '../../nucleo/cache/memoria.ts'
import { idTipo } from '../../nucleo/citas/index.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { quitarStopwords, terminosSignificativos } from '../../nucleo/parse/stopwords.ts'
import { colapsarEspacios, paraComparar, sinTildes } from '../../nucleo/parse/texto.ts'
import { mensajeDe, registrar } from '../../nucleo/registro.ts'
import { BASE_GESTOR, entidadesDe, idDeTipo, traer } from './portal.ts'

export type Resultado = { readonly id: string; readonly titulo: string; readonly resumen: string; readonly url: string }

export type Filtros = { readonly palabras?: string; readonly tipo?: string; readonly numero?: string; readonly anio?: string; readonly institucion?: string }

type Encontrado = { readonly items: ReadonlyArray<Resultado>; readonly nota?: string; readonly omitida?: string }

const TIPDOC_ACTO_LEGISLATIVO = String(idTipo('acto legislativo'))
const guardadas = new Memoria<ReadonlyArray<Resultado>>({ entradas: 128 })

function leerResultados(html: string, termino: string): Resultado[] {
  const declarados = /encontrados:\s*(\d+)/i.exec(html)?.[1]
  if (!declarados) throw new CanarioError('no aparece "Número de documentos encontrados"')
  const aguja = paraComparar(termino)
  const porId = new Map<string, Resultado>()
  cargar(html).find('a[href*="norma.php?i="]').cada((a) => {
    const id = (a.attr('href') ?? '').replace(/\D/g, '')
    if (!id || porId.has(id)) return
    const textos = (selector: string): string[] => a.find(selector).mapa((n) => colapsarEspacios(n.text())).filter(Boolean)
    const items = textos('li')
    const parrafos = items.length ? items : textos('p')
    const resumen = (aguja && parrafos.find((t) => paraComparar(t).includes(aguja))) || parrafos.join(' ')
    const todo = colapsarEspacios(a.text())
    const titulo = colapsarEspacios(a.find('h5').text()) || (resumen && todo.endsWith(resumen) ? todo.slice(0, -resumen.length) : todo).trim()
    porId.set(id, { id, titulo, resumen, url: `${BASE_GESTOR}/norma.php?i=${id}` })
  })
  if (Number(declarados) > 0 && !porId.size) throw new CanarioError('hay resultados pero ningún enlace de norma')
  return [...porId.values()]
}

async function consultar(p: URLSearchParams, termino = ''): Promise<ReadonlyArray<Resultado>> {
  const consulta = new URLSearchParams([...p, ['t', 'ejecuta_busqueda_avanzada2']]).toString()
  const clave = `${consulta}|${termino}`
  const guardada = guardadas.obtener(clave)
  if (guardada) return guardada
  const items = leerResultados(await traer(`${BASE_GESTOR}/gestion/funphp/funajax.php?${consulta}`), termino)
  return items.length ? guardadas.poner(clave, items, TTL_BUSQUEDA_MS) : items
}

const avisoPalabrasVacias = (palabras: string): string[] => {
  const { descartadas } = quitarStopwords(palabras)
  return descartadas.length ? [`Se ignoraron palabras vacías (${descartadas.join(', ')}): el buscador del portal las une con OR e inundan el resultado.`] : []
}

const entero = (v: string | undefined): string => String(Number((v ?? '').replace(/\D/g, '')) || '')

async function parametros(f: Filtros): Promise<{ p: URLSearchParams; notas: string[] }> {
  const id = f.tipo && (await idDeTipo(f.tipo))
  const campos = { palabras: f.palabras && quitarStopwords(f.palabras).usadas, tipdoc: id, nrodoc: entero(f.numero), ano: entero(f.anio) }
  const notas = f.palabras ? avisoPalabrasVacias(f.palabras) : []
  if (f.tipo && !id) notas.push(`El Gestor no tiene el tipo "${f.tipo}"; se buscó sin filtrar por tipo.`)
  return { p: new URLSearchParams(Object.entries(campos).filter((c): c is [string, string] => Boolean(c[1]))), notas }
}

const con = (p: URLSearchParams, campo: string, valor: string): URLSearchParams => {
  const q = new URLSearchParams(p)
  q.set(campo, valor)
  return q
}

const sinRepetir = (items: ReadonlyArray<Resultado>): Resultado[] => [...new Map([...items].reverse().map((i) => [i.id, i])).values()].reverse()

const henoDe = (i: Resultado): string => paraComparar(`${i.titulo} ${i.resumen}`)

async function buscarPorEntidad(f: Filtros, entidades: ReadonlyArray<string>): Promise<Encontrado> {
  const { palabras = '', ...resto } = f
  const { p, notas } = await parametros(resto)
  const items: Resultado[] = []
  for (const entidad of entidades) items.push(...(await consultar(con(p, 'entidad1', entidad))))
  const terminos = terminosSignificativos(palabras)
  if (terminos.length) {
    notas.push('El Gestor no combina entidad y palabras (medido el 2026-12-04: devuelve 0); se listó la entidad y se filtraron las palabras en título y resumen.')
  } else notas.push(...avisoPalabrasVacias(palabras))
  const filtrados = sinRepetir(items).filter((i) => terminos.every((t) => henoDe(i).includes(t)))
  return { items: filtrados, nota: notas.join(' ') || undefined }
}

// El portal trata la palabra con tilde y sin ella como búsquedas distintas.
async function conVarianteSinTildes(p: URLSearchParams, palabras: string, items: ReadonlyArray<Resultado>): Promise<Encontrado> {
  const usadas = p.get('palabras') ?? ''
  if (sinTildes(usadas) === usadas) return { items }
  try {
    const unidos = sinRepetir([...items, ...(await consultar(con(p, 'palabras', sinTildes(usadas)), palabras))])
    if (unidos.length === items.length) return { items }
    return { items: unidos, nota: 'Se unieron los resultados con y sin tildes: el portal los trata como búsquedas distintas.' }
  } catch (e) {
    registrar({ evento: 'gestor_busqueda_sin_tildes', error: mensajeDe(e) })
    return { items }
  }
}

function ordenadosPorPalabras(items: ReadonlyArray<Resultado>, palabras: string, pedidas: string): { items: ReadonlyArray<Resultado>; notas: string[] } {
  const terminos = terminosSignificativos(palabras)
  if (!items.length || !palabras) return { items, notas: [] }
  const contados = items.map((item) => ({ item, heno: henoDe(item) })).map((x) => ({ ...x, n: terminos.filter((t) => x.heno.includes(t)).length }))
  const completas = contados.filter((c) => c.n === terminos.length).length
  const ausentes = pedidas.split(' ').filter((t) => t && !contados.some((c) => c.heno.includes(paraComparar(t))))
  const notas = [
    terminos.length > 0 &&
      completas < items.length &&
      `${completas} de ${items.length} resultado(s) contienen ${terminos.length > 1 ? `las ${terminos.length} palabras` : 'la palabra'} en título o resumen (el portal busca también en otros campos y une con OR); van primero los que cubren más.`,
    ausentes.length > 0 &&
      `Atención: ${ausentes.map((t) => `"${t}"`).join(' y ')} ${ausentes.length === 1 ? 'no aparece' : 'no aparecen'} en ningún resultado — el portal une los términos con OR, así que coincidió solo el resto.`,
  ].filter((n) => n !== false)
  return { items: contados.sort((a, b) => b.n - a.n).map((c) => c.item), notas }
}

export async function buscar(f: Filtros): Promise<Encontrado> {
  if (f.institucion && !f.numero) {
    const entidades = await entidadesDe(f.institucion)
    if (entidades.length) return buscarPorEntidad(f, entidades)
    const omitida = `El catálogo del Gestor no tiene una entidad para "${f.institucion}": se omitió este paso en vez de buscar sin filtro y devolver normas de otra entidad.`
    return { items: [], omitida }
  }
  const { p, notas } = await parametros(f)
  if (!p.size) throw new Error('Indica al menos un filtro o unas palabras para buscar.')
  const palabras = f.palabras ?? ''
  let usados = p
  let items = await consultar(p, palabras)
  const numero = p.get('nrodoc') ?? ''
  if (!items.length && numero.length === 1 && p.get('tipdoc') === TIPDOC_ACTO_LEGISLATIVO) {
    usados = con(p, 'nrodoc', `0${numero}`)
    items = await consultar(usados, palabras)
  }
  const unidos = await conVarianteSinTildes(usados, palabras, items)
  const orden = ordenadosPorPalabras(unidos.items, palabras, p.get('palabras') ?? '')
  return { items: orden.items, nota: [...notas, unidos.nota, ...orden.notas].filter(Boolean).join(' ') || undefined }
}
