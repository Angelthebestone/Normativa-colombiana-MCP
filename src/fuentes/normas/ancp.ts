/** Lector limpio de Relatoría ANCP-CCE vía WP REST API para evitar la barra de botones del HTML. */
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { listaJson } from '../../nucleo/parse/json.ts'
import { cargar, textoDe } from '../../nucleo/parse/limpieza.ts'
import { pedir } from '../../nucleo/http/index.ts'
import { exigirOrigen } from '../sectorial/adaptador.ts'
import ancp from '../sectorial/propios/ancp.ts'
import { deSectorial } from './actos.ts'
import { refDe, type FuenteNorma, type Lectura } from './tipos.ts'

type WpDetalle = {
  readonly date?: string
  readonly link?: string
  readonly title?: { readonly rendered?: string }
  readonly content?: { readonly rendered?: string }
}

async function leer(urlDocumento: string): Promise<Lectura> {
  const u = exigirOrigen(ancp, urlDocumento)
  const partes = u.pathname.split('/').filter(Boolean)
  const tipo = partes[0]
  const slug = partes[1]
  if ((tipo !== 'normativa' && tipo !== 'conceptos') || !slug) {
    throw new CanarioError(`la URL de ANCP-CCE no tiene forma /normativa/<slug>/ ni /conceptos/<slug>/: ${urlDocumento}`)
  }
  const apiUrl = `https://relatoria.colombiacompra.gov.co/wp-json/wp/v2/${tipo}?slug=${encodeURIComponent(slug)}&_fields=date,link,title,content`
  const r = await pedir(apiUrl, 30_000)
  if (r.status !== 200) throw new Error(`La Relatoría de ANCP-CCE respondió ${r.status} al leer ${urlDocumento}.`)

  const lista = listaJson<WpDetalle>(r.cuerpo, 'la lectura de Relatoría ANCP-CCE')
  const item = lista[0]
  if (!item?.content?.rendered) {
    throw new CanarioError(`la Relatoría de ANCP-CCE no devolvió contenido legible para ${urlDocumento}`)
  }
  const titulo = cargar(item.title?.rendered ?? '').text().trim() || `Acto de ${ancp.nombre}`
  const texto = textoDe(cargar(`<body>${item.content.rendered}</body>`), 'body')
  if (!texto) throw new CanarioError(`el documento de ANCP-CCE quedó vacío al extraer texto (${urlDocumento})`)
  const fecha = item.date?.slice(0, 10)
  return {
    titulo,
    url: item.link?.trim() || u.toString(),
    texto,
    ficha: fecha ? [`Fecha de publicación en relatoría: ${fecha}`] : [],
  }
}

export const ANCP: FuenteNorma = {
  ...deSectorial(ancp),
  leer: (ref) => leer(refDe(ref, 'sectorial').url),
}
