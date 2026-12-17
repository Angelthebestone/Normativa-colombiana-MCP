import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, sinTildes } from '../../../nucleo/parse/texto.ts'
import { sinVacias } from '../../../nucleo/parse/stopwords.ts'
import { pedir } from '../../../nucleo/http/index.ts'

const BASE = 'https://www.anla.gov.co/wanla/eureka/'

export const SECCIONES = {
  leyes: 'normativa/leyes',
  'licencia-ambiental': 'articulos-relacionados-licencia-ambiental',
  biodiversidad: 'articulos-relacionados-biodiversidad',
  'cambio-climatico': 'articulos-relacionados-cambio-climatico',
  'consulta-previa': 'articulos-relacionados-consulta-previa',
  'impacto-ambiental': 'articulos-relacionados-impacto-ambiental',
  'participacion-ciudadana': 'articulos-relacionados-participacion-ciudadana',
} as const
export type SeccionAnla = keyof typeof SECCIONES

export type EntradaAnla = {
  titulo: string
  cita: string
  desmentida: string
  resumen: string
  url: string
}

const CITAS = /\b(Ley|Decreto(?:\s*[–—-]?\s*Ley)?|Resoluci[óo]n|Acuerdo|Circular)\s+(\d[\d.]*)\s+de\s+(\d{4})\b/gi
const UNA_CITA = new RegExp(CITAS.source, 'i')
const clase = (s: string): string => sinTildes(s).toLowerCase().replace(/[^a-z]/g, '')

export async function listar(
  seccion: SeccionAnla,
  desde = 0,
): Promise<{ items: EntradaAnla[]; desde: number; siguiente: number | null; url: string }> {
  const inicio = Math.max(0, Math.trunc(desde))
  const url = `${BASE}${SECCIONES[seccion]}${inicio ? `?start=${inicio}` : ''}`
  const r = await pedir(url, 40_000)
  if (r.status !== 200) throw new Error(`Eureka (ANLA) respondió ${r.status}.`)

  const $ = cargar(r.cuerpo)
  const articulos = $('div.article, [itemprop=blogPost], ul.com-tags-tag__category > li')
  if (!articulos.length) {
    throw new CanarioError(
      `la sección "${seccion}" de Eureka no devolvió entradas con ninguna de sus dos plantillas (blog y etiqueta): ` +
        `su HTML cambió. Es esta sección, no todo el portal: otras secciones pueden seguir respondiendo, pruébalas ` +
        `antes de dar ANLA por caída`,
    )
  }

  const items: EntradaAnla[] = []
  articulos.each((_, el) => {
    const $e = $(el)
    const titulo = colapsarEspacios($e.find('.article-header, h1, h2, h3').first().text()) || colapsarEspacios($e.find('a').first().text())
    if (!titulo) return
    const href = $e.find('a[href]').first().attr('href') ?? ''
    // Eureka usa guion largo ("Decreto – Ley"): sin normalizarlo se extraería "Ley ...".
    const cita = (
      titulo.match(/\bDecreto\s*[–—-]\s*Ley\s+\d[\d.]*\s+de\s+\d{4}/i)?.[0].replace(/\s*[–—-]\s*/, ' ') ??
      titulo.match(/\b(?:Ley|Decreto(?:\s+Ley)?|Resoluci[óo]n|Acuerdo|Circular)\s+\d[\d.]*\s+de\s+\d{4}/i)?.[0] ??
      ''
    ).replace(/\s+/g, ' ')
    const resumen = (colapsarEspacios($e.find('.article-introtext').text()) || colapsarEspacios($e.text()).slice(titulo.length))
      .slice(0, 400)
      .trim()

    // Exige mismo año para no confundir citas incidentales en el resumen.
    const suya = cita.match(UNA_CITA)
    let desmentida = ''
    if (suya) {
      for (const m of resumen.matchAll(CITAS)) {
        if (m[3] === suya[3] && m[2] !== suya[2] && clase(m[1]!) === clase(suya[1]!)) {
          desmentida = `${m[1]} ${m[2]} de ${m[3]}`.replace(/\s+/g, ' ')
          break
        }
      }
    }

    items.push({
      titulo,
      cita,
      desmentida,
      resumen,
      url: href ? new URL(href, BASE).toString() : url,
    })
  })

  // El salto ?start=N varía por plantilla (10 blog, 20 etiquetas); se toma el siguiente enlace mayor.
  const siguiente =
    $('a[href*="start="]')
      .map((_, a) => Number(new URL($(a).attr('href') ?? '', BASE).searchParams.get('start')))
      .get()
      .filter((n) => Number.isFinite(n) && n > inicio)
      .sort((a, b) => a - b)[0] ?? null

  return { items, desde: inicio, siguiente, url }
}

// Eureka no tiene buscador ni admite páginas mayores: «leyes» son ~21 páginas de 10 (medido el 2026-12-16).
const PAGINAS_MAXIMAS = 25
// Las 21 páginas tardaron unos 40 s a una por segundo (medido el 2026-12-16); pasado el plazo se responde con lo leído.
const PLAZO_MS = 60_000

export type BusquedaEureka = { readonly texto: string; readonly limite: number; readonly acepta: (e: EntradaAnla) => boolean }
export type FinDelRecorrido = 'completo' | 'limite' | 'paginas' | 'plazo'

/** Recorre «leyes» página a página, a una por segundo, hasta reunir `limite` entradas que casan y `acepta`, acabar o agotar el plazo. O(p·n). */
export async function buscarEnLeyes(b: BusquedaEureka): Promise<{ items: EntradaAnla[]; leidas: number; fin: FinDelRecorrido }> {
  const tope = Date.now() + PLAZO_MS
  const items: EntradaAnla[] = []
  let desde: number | null = 0
  let leidas = 0
  while (desde !== null && leidas < PAGINAS_MAXIMAS && items.length < b.limite && Date.now() < tope) {
    const r = await listar('leyes', desde)
    items.push(...filtrar(r.items, b.texto).filter(b.acepta))
    leidas += 1
    desde = r.siguiente
  }
  const fin: FinDelRecorrido =
    desde === null ? 'completo' : items.length >= b.limite ? 'limite' : leidas >= PAGINAS_MAXIMAS ? 'paginas' : 'plazo'
  return { items: items.slice(0, b.limite), leidas, fin }
}

// «1.333» y «1333» son el mismo número: sin el punto, «Ley 1333» no casaría la entrada que lo escribe con punto.
const palabrasDe = (s: string): string[] => sinTildes(s).toLowerCase().replace(/(\d)\.(?=\d{3})/g, '$1').split(/[^a-z0-9]+/).filter(Boolean)

// Todas las palabras, en cualquier orden: un número casa entero («675» no casa «6750») y una palabra por su comienzo («ambiental» casa «ambientales»).
const filtrar = (items: EntradaAnla[], texto: string): EntradaAnla[] => {
  const pedidas = sinVacias(palabrasDe(texto))
  if (!pedidas.length) return items
  return items.filter((i) => {
    const propias = palabrasDe(`${i.titulo} ${i.resumen}`)
    return pedidas.every((w) => (/^\d+$/.test(w) ? propias.includes(w) : propias.some((p) => p.startsWith(w))))
  })
}
