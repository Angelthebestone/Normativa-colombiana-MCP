/**
 * Superintendencia Financiera: un índice de años que lleva a tres tablas por año
 * (circulares externas, cartas circulares y resoluciones).
 *
 * Tiene motor propio porque el listado no está en la URL que se pide: hay que
 * encadenar redirecciones hasta el índice, leer de su tabla el año pedido y
 * juntar después las tres tablas de ese año.
 */
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, limpiarTermino, sinTildes } from '../../nucleo/parse/texto.ts'
import { pedir } from '../../nucleo/http.ts'
import { anioBogota } from '../../nucleo/fecha.ts'
import { regulador, type ActoSectorial, type OpcionesSectorial } from '../sectorial.ts'
import { enPaginas, recorteDe } from './listado.ts'

const FINANCIERA = 'https://www.superfinanciera.gov.co'
const INDICE_FINANCIERA = `${FINANCIERA}/publicaciones/20149/`
type TipoActo = 'Circular Externa' | 'Carta Circular' | 'Resolución'
const TIPOS_FINANCIERA: readonly TipoActo[] = ['Circular Externa', 'Carta Circular', 'Resolución']

/**
 * El sitio encadena hasta tres redirecciones (301 y 302 mezclados) y `pedir` no
 * las sigue; se resuelven aquí leyendo `Location`.
 */
async function pedirSiguiendo(url: string, saltos = 6): ReturnType<typeof pedir> {
  let actual = url
  for (let i = 0; i < saltos; i++) {
    const r = await pedir(actual, 40_000)
    if (r.status >= 300 && r.status < 400 && r.cabeceras['location']) {
      actual = new URL(r.cabeceras['location'], actual).toString()
      continue
    }
    return r
  }
  throw new Error(`La Superfinanciera encadenó más de ${saltos} redirecciones al pedir ${url}.`)
}

/** Año → URL del listado de cada tipo, leída de la tabla índice. */
async function indiceFinanciera(): Promise<Map<string, Record<TipoActo, string>>> {
  const r = await pedirSiguiendo(INDICE_FINANCIERA)
  if (r.status !== 200) throw new Error(`La Superfinanciera respondió ${r.status} al pedir el índice de circulares.`)

  const $ = cargar(r.cuerpo)
  const tabla = $('table').first()
  if (!tabla.length) throw new CanarioError('la página de circulares, cartas circulares y resoluciones ya no trae su tabla de años')

  const mapa = new Map<string, Record<TipoActo, string>>()
  tabla.find('tr').each((_, tr) => {
    const $tr = $(tr)
    if ($tr.find('th').length) return
    const enlaces = $tr.find('td a[href]')
    if (enlaces.length < 3) return
    const anio = colapsarEspacios(enlaces.eq(0).text())
    if (!/^\d{4}$/.test(anio)) return
    mapa.set(anio, {
      'Circular Externa': new URL(enlaces.eq(0).attr('href') ?? '', INDICE_FINANCIERA).toString(),
      'Carta Circular': new URL(enlaces.eq(1).attr('href') ?? '', INDICE_FINANCIERA).toString(),
      Resolución: new URL(enlaces.eq(2).attr('href') ?? '', INDICE_FINANCIERA).toString(),
    })
  })
  if (!mapa.size) throw new CanarioError('la tabla de años de circulares de la Superfinanciera no trajo ningún año legible')
  return mapa
}

/**
 * La tabla de cada año trae Número, Fecha y Descripción, pero la fecha es solo
 * día y mes («Mayo 11»): el año lo aporta la página, que se verificó al
 * construir el índice. El marcado cambia entre años, siempre con tres celdas.
 */
async function filasFinanciera(url: string, tipo: TipoActo, anio: string): Promise<ActoSectorial[]> {
  const r = await pedirSiguiendo(url)
  if (r.status !== 200) {
    throw new CanarioError(`la página de ${tipo.toLowerCase()}s de ${anio} respondió ${r.status} (la tabla de años apuntaba aquí)`)
  }
  const $ = cargar(r.cuerpo)
  const tabla = $('table').first()
  if (!tabla.length) throw new CanarioError(`la página de ${tipo.toLowerCase()}s de ${anio} ya no trae su tabla de actos`)

  const items: ActoSectorial[] = []
  tabla.find('tr').each((_, tr) => {
    const $tr = $(tr)
    if ($tr.find('th').length) return
    const celdas = $tr.find('td')
    if (celdas.length < 3) return
    const numero = colapsarEspacios(celdas.eq(0).text())
    const fecha = colapsarEspacios(celdas.eq(1).text())
    const epigrafe = colapsarEspacios(celdas.eq(2).text())
    if (!numero && !epigrafe) return
    const href = celdas.eq(0).find('a').first().attr('href') ?? ''
    items.push({ tipo, numero, anio, fecha: fecha ? `${fecha} de ${anio}` : anio, epigrafe, url: href ? new URL(href, url).toString() : url })
  })
  return items
}

export default regulador({
  id: 'superfinanciera',
  nombre: 'Superintendencia Financiera de Colombia',
  sector: 'Sector financiero, asegurador y bursátil',
  portal: INDICE_FINANCIERA,
  tiposDocumento: ['Circular Externa', 'Carta Circular', 'Resolución'],
  advertencia:
    'Solo cubre Circulares Externas, Cartas Circulares y Resoluciones desde 2005 (antes de eso, nada publicado ' +
    'aquí). No incluye la Circular Básica Jurídica, la Financiera ni la Contable y Financiera: esas son ' +
    'compilaciones vivas que se actualizan por capítulos, no actos individuales con número y fecha propios, y no ' +
    'aparecen en este listado. Los documentos son PDF sin texto extraíble aquí. La "fecha" que da el portal por ' +
    'fila es solo día y mes; el año se toma de la página en la que aparece, no del propio acto. No publica vigencia.',
  async buscar(opts: OpcionesSectorial) {
    const anio = opts.anio?.trim() || String(anioBogota())
    if (!/^\d{4}$/.test(anio)) throw new Error(`Año inválido: "${anio}". Usa cuatro dígitos, p.ej. "2024".`)

    const mapa = await indiceFinanciera()
    const urls = mapa.get(anio)
    if (!urls) {
      const anios = [...mapa.keys()].sort()
      throw new Error(`La Superfinanciera no publica circulares para ${anio}. Cubre de ${anios[0]} a ${anios[anios.length - 1]}.`)
    }

    const todas = (await Promise.all(TIPOS_FINANCIERA.map((t) => filasFinanciera(urls[t], t, anio)))).flat()
    if (!todas.length) {
      throw new CanarioError(`ninguna de las tres tablas de ${anio} (circulares, cartas circulares, resoluciones) trajo filas legibles`)
    }
    const aguja = opts.texto ? sinTildes(limpiarTermino(opts.texto)).toLowerCase().trim() : ''
    const filtradas = aguja ? todas.filter((x) => sinTildes(`${x.numero} ${x.epigrafe}`).toLowerCase().includes(aguja)) : todas

    return {
      items: enPaginas(filtradas, recorteDe(opts)),
      total: filtradas.length,
      nota: `También se consultaron las cartas circulares (${urls['Carta Circular']}) y las resoluciones (${urls.Resolución}) de ${anio}; esta URL es solo la de circulares externas.`,
      url: urls['Circular Externa'],
    }
  },
})
