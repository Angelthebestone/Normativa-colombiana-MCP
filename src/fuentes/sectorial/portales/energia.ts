import { primerAnio } from '../../../nucleo/fecha.ts'
import { exigirOrigen, pedir, pedirOk } from '../../../nucleo/http/index.ts'
import type { Lectura } from '../../../nucleo/norma/fuente.ts'
import { esDelAnio, filtrarPorTipo, identidadDeTitulo, normalizarNumero, tipoCompatible } from '../../../nucleo/norma/identidad.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { listaJson } from '../../../nucleo/parse/json.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { sinVacias } from '../../../nucleo/parse/stopwords.ts'
import { colapsarEspacios, paraComparar, textoDeFragmento } from '../../../nucleo/parse/texto.ts'
import { esActoDePersonal, regulador, type ActoSectorial, acto, actosDe, celdasDe, conTexto, delAnio, limpio, leerUnaVez } from '../adaptador.ts'
import { leerPdf } from '../../../nucleo/documento/lectura.ts'

const MME = 'https://normativame.minenergia.gov.co'
const CONSULTA = `${MME}/loader.php`
const POR_PAGINA = 10
const PAGINAS_MME = 10
const CABECERAS = ['Nombre estandar', 'Tipo de Norma', 'Vigencia', 'Resumen']
const VACIO = 'No se encontraron registros'
// La posición es el id del formulario del portal, desde 1.
const TIPOS_MME = ['Resolución', 'Decreto', 'Circular', 'Acuerdo', 'Ley', 'Concepto', 'Sentencia Judicial', 'Proyecto de Ley', 'Acto Legislativo', 'Convenio', 'Certificación', 'Política']

function leerPaginaMme(html: string, url: string): { actos: ActoSectorial[]; hayMas: boolean } {
  const pagina = cargar(html)
  const tabla = pagina.find('table#date_table')
  if (!tabla.length && html.includes(VACIO)) return { actos: [], hayMas: false }
  if (!tabla.length) throw new CanarioError(`la búsqueda de Minenergia (${url}) no trae la tabla #date_table ni «${VACIO}»`)
  const th = tabla.find('thead th').mapa(limpio)
  const cambiadas = CABECERAS.flatMap((c, i) => (th[i] === c ? [] : [`${i}: «${th[i] ?? ''}» en vez de «${c}»`]))
  if (cambiadas.length) throw new CanarioError(`la tabla de Minenergia cambió sus columnas (${cambiadas.join(', ')})`)
  const filas = tabla.find('tbody tr')
  const actos = actosDe({ raiz: pagina }, {
    filas,
    base: MME,
    repetidos: true,
    enlace: (tr) => tr.find('td').eq(0).find('a[href]').attr('href'),
    leer(tr) {
      const [numero, tipo, fecha = '', epigrafe = ''] = celdasDe(tr)
      return numero && tipo && /^\d{2}\/\d{2}\/\d{4}$/.test(fecha) ? { tipo, numero, anio: fecha.slice(-4), fecha, epigrafe } : null
    },
  })
  if (actos.length < filas.length) throw new CanarioError(`una fila del listado de Minenergia (${url}) perdió su número, tipo, fecha o enlace`)
  return { actos, hayMas: filas.length === POR_PAGINA }
}

const rotuloMme = (a: { tipo: string; numero: string; anio: string }): string => [a.tipo, normalizarNumero(a.numero), a.anio && `de ${a.anio}`].filter(Boolean).join(' ')

export const minenergia = regulador({
  id: 'minenergia',
  nombre: 'Sistema de Información Normativa del Ministerio de Minas y Energía',
  cobertura: 'minas, energía, hidrocarburos y gas; tipos: Resolución, Decreto, Circular, Acuerdo, Ley, Concepto, Sentencia Judicial, Proyecto de Ley, Acto Legislativo, Convenio, Certificación, Política.',
  advertencia: 'Cubre el Sistema de Información Normativa del Ministerio de Minas y Energía: los actos que el portal publica desde 1995 (resoluciones, decretos, circulares, leyes, acuerdos, conceptos y demás tipos de su formulario). El listado pagina de 10 en 10 y el portal no muestra el total de coincidencias. La columna «Vigencia» trae la fecha de vigencia del acto, no su estado: el «Estado» («Vigente», «Derogada»…) solo consta en la ficha y se traslada literal al leer la norma; esta fuente no deduce vigencia. Con palabras y tipo a la vez el buscador mezcla tipos (medido el 2026-12-04) y el tipo se filtra en local. Los actos de personal reconocibles (nombramientos, encargos, licencias) se omiten y la nota dice cuántos; los demás actos internos del Ministerio no se distinguen. El texto se lee del PDF enlazado en la ficha; si la ficha no lo enlaza o es un escaneo, se dice y se remite a la ficha. Los anexos no se descargan. No cubre los actos de la CREG, la ANH, la UPME ni la ANM, que tienen su fuente propia.',
  emisor: 'Ministerio de Minas y Energía',
  limiteExacto: true,
  portal: `${CONSULTA}?lServicio=Normatividad&lTipo=User&lFuncion=buscar`,
  async buscar({ texto = '', tipo = '', anio = '', limite }) {
    const idTipo = tipo ? TIPOS_MME.findIndex((t) => tipoCompatible(tipo, t)) + 1 : 0
    if (tipo && !idTipo) throw new ArgumentoInvalidoError(`Minenergia no publica el tipo "${tipo}". Usa uno de: ${TIPOS_MME.join(', ')}.`)
    const filtros: Record<string, string> =
      tipo && !texto
        ? { lFuncion: 'avanzado', id_tiponorma: String(idTipo), vigencia_inicio: anio && `01/01/${anio}`, vigencia_fin: anio && `31/12/${anio}` }
        : { lFuncion: 'buscar', nor_palabras: texto, vigencia: anio }
    const items: ActoSectorial[] = []
    let omitidos = 0
    let leidas = 0
    let hayMas = true
    while (hayMas && leidas < PAGINAS_MME && items.length < limite) {
      leidas++
      const url = conTexto(CONSULTA, { lServicio: 'Normatividad', lTipo: 'User', ...filtros, genPag: leidas > 1 ? String(leidas) : '' })
      const pagina = leerPaginaMme((await pedirOk('El portal de Minenergia', url, { plazo: 60_000 })).cuerpo, url)
      hayMas = pagina.hayMas
      for (const a of pagina.actos) {
        if (items.length >= limite) break
        if (esActoDePersonal(a.epigrafe)) omitidos++
        else if (!texto || !tipo || tipoCompatible(tipo, a.tipo)) items.push({ ...a, titulo: rotuloMme(a) })
      }
    }
    const nota = [
      !texto && !tipo && !anio && `Sin palabras, tipo ni año se lista desde lo más reciente en el portal (${minenergia.nombre}).`,
      leidas > 1 && `Se leyeron ${leidas} páginas de 10 filas; el portal no muestra el total de coincidencias.`,
      tipo && texto && `El buscador por palabras no filtra por tipo sin mezclar tipos: se filtró "${tipo}" en local.`,
      omitidos && `${omitidos} acto(s) de personal omitido(s).`,
      items.length >= limite && hayMas && `El portal no publica el total; se muestran ${limite}.`,
    ].filter(Boolean).join(' ')
    return { items, nota }
  },
  async leer(pedida): Promise<Lectura> {
    const url = exigirOrigen(minenergia, pedida)
    const pagina = cargar((await pedirOk('El portal de Minenergia', url, { plazo: 60_000 })).cuerpo)
    const datos = new Map<string, string>()
    pagina.find('div.form-group span strong').cada((n) => {
      const rotulo = limpio(n).replace(/:$/, '')
      if (!datos.get(rotulo)) datos.set(rotulo, limpio(n.parent().next('span')))
    })
    const [estado, tipo, numero, vigencia = ''] = ['Estado', 'Tipo', 'Nombre estandar', 'Vigencia'].map((r) => datos.get(r))
    if (!estado || !tipo || !numero) throw new CanarioError(`la ficha de Minenergia (${url}) ya no trae Estado, Tipo o Nombre estandar`)
    const ruta = (pagina.find('iframe[src]').attr('src') ?? '').replace(/^\/?public_html\//, '').trim()
    const pdf = ruta && /\.pdf$/i.test(new URL(ruta, MME).pathname) ? new URL(ruta, MME).toString() : ''
    const anexos = pagina.find('#tabla-anexos a[href]').mapa(limpio).join('; ')
    const dato = (r: string): string => datos.get(r) || '(vacío en el portal)'
    const base = {
      titulo: `${rotuloMme({ tipo, numero, anio: primerAnio(vigencia) || primerAnio(pdf) })} (Ministerio de Minas y Energía)`,
      url,
      ficha: [
        ...['Tema', 'Subtema', 'Entidad'].map((r) => `${r}: ${dato(r)}`),
        `Vigencia (fecha que publica la ficha): ${dato('Vigencia')}`,
        `Estado (ficha del portal, copiado tal cual): ${estado}`,
        pdf && `PDF: ${pdf}`,
        anexos && `Anexos de la ficha (no se descargan): ${anexos}`,
      ].filter(Boolean),
    }
    if (!pdf) return { ...base, texto: '', sinTexto: `La ficha del portal no enlaza el PDF del acto (solo sus anexos, si los tiene). Ábrela en el navegador para leerlo: ${url}` }
    return { ...(await leerPdf(minenergia, { titulo: base.titulo, url, urlPdf: pdf })), ...base }
  },
})

const UPME = 'https://www.upme.gov.co'
const TOPE_UPME = 50
// El máximo de filas por página que admite wp-json.
const TOPE_WORDPRESS = 100

const actoUpme = (titulo: string, epigrafe: string, url: string): ActoSectorial => {
  // «Circular No.053 de 2019» y «Circular No.044-2019»: el año no es parte del número.
  const m = /^(\S+)\s+(?:N(?:o|°|º)\.?\s*)?(\d+(?:-(?!(?:19|20)\d{2}\b)\d+)*)(?:\s*(?:de\s+|-\s*)?((?:19|20)\d{2})\b)?/i.exec(titulo)
  return { tipo: m?.[1] ?? '', numero: m?.[2] ?? '', anio: m?.[3] ?? '', fecha: '', titulo, epigrafe, url }
}

type EntradaUpme = { readonly title?: { readonly rendered?: string }; readonly excerpt?: { readonly rendered?: string }; readonly link?: string }

export const upme = regulador({
  id: 'upme',
  nombre: 'UPME',
  portal: `${UPME}/nosotros/biblioteca-juridica/biblioteca-juridica/`,
  dominiosDocumento: ['https://docs.upme.gov.co', UPME],
  cobertura: 'Resoluciones y circulares de la Unidad de Planeación Minero Energética.',
  limitaciones: 'Listado del portal sin estado de vigencia; el texto sale del PDF publicado.',
  notaDeBusqueda: 'La UPME publica circulares y resoluciones como PDF, sin estado de vigencia.',
  async buscar({ texto, tipo, anio, limite }) {
    // El portal no filtra por año: con anio o tipo se piden más filas y se recorta después.
    const filas = anio ? TOPE_WORDPRESS : tipo ? TOPE_UPME : limite
    const url = conTexto(`${UPME}/wp-json/wp/v2/circular_resolucion`, { per_page: String(filas), page: '1', search: texto })
    const r = await pedir(url, { plazo: 40_000, accept: 'application/json' })
    if (r.status !== 200 && r.status !== 400) throw new Error(`El portal de la UPME respondió ${r.status} al pedir ${url}.`)
    const crudos = r.status === 400 ? [] : listaJson<EntradaUpme>(r.cuerpo, 'la respuesta de wp-json de la UPME')
    let actos = crudos.map((c) => actoUpme(textoDeFragmento(c.title?.rendered ?? ''), textoDeFragmento(c.excerpt?.rendered ?? ''), c.link ?? ''))
    if (r.status === 200 && !actos.length && texto) {
      const portal = await pedir(conTexto(upme.portal, { q: texto }).replace(/\+/g, '%20'), { plazo: 40_000 })
      const pagina = cargar(portal.status === 200 ? portal.cuerpo : '')
      actos = pagina.find('.bj-tarjeta').mapa((el) => {
        const leer = (selector: string): string => limpio(el.find(selector).first())
        return actoUpme(leer('.bj-tarjeta-titulo'), leer('.bj-tarjeta-texto') || leer('p'), el.find('.bj-btn-consultar').attr('href') ?? '')
      }).filter((a) => a.titulo)
    }
    const items = delAnio(filtrarPorTipo(actos.filter((a) => !esActoDePersonal(a.epigrafe)), tipo), anio)
    const nota = anio && crudos.length === filas ? `Solo se revisaron las ${filas} primeras coincidencias del portal: que un acto de ${anio} no aparezca no prueba que no esté.` : undefined
    return { items: items.slice(0, limite), nota }
  },
})

const ANH = 'https://www.anh.gov.co'
const NORMATIVIDAD_ANH = `${ANH}/es/normatividad2/normatividad/`
const TIPOS_ANH: ReadonlyArray<readonly [string, string]> = [['Acto Legislativo', '9'], ['Acuerdo', '10'], ['Circular', '11'], ['Decreto', '12'], ['Ley', '13'], ['Resolución', '14']]

export const anh = regulador({
  id: 'anh',
  nombre: 'Agencia Nacional de Hidrocarburos',
  portal: `${ANH}/`,
  cobertura: 'Acuerdos, resoluciones y circulares de la Agencia Nacional de Hidrocarburos.',
  limitaciones: 'Listado del portal sin estado de vigencia; el texto sale del PDF publicado.',
  notaDeBusqueda: 'La ANH publica su normativa como PDF, sin estado de vigencia.',
  async buscar({ texto, numero, tipo, anio }) {
    const type = tipo && TIPOS_ANH.find(([t]) => tipoCompatible(tipo, t))?.[1]
    const url = conTexto(NORMATIVIDAD_ANH, { type, number: numero?.replace(/\D/g, ''), keyword: numero ? undefined : texto, start_date: anio && `${anio}-01-01`, end_date: anio && `${anio}-12-31`, page: '1' })
    const { cuerpo } = await pedirOk('El portal de la ANH', url)
    const pagina = cargar(cuerpo)
    const filas = pagina.find('tbody tr')
    if (!filas.length && !/name="keyword"/.test(cuerpo)) throw new CanarioError('la página de normatividad de la ANH ya no trae su formulario de búsqueda')
    const actos = actosDe({ raiz: pagina }, {
      filas,
      base: ANH,
      repetidos: true,
      enlace: (tr) => tr.find('a[href$=".pdf"]').attr('href') ?? tr.find('a[title="Detalle"], a[href*="/normatividad2/normatividad/"]').last().attr('href') ?? url,
      leer(tr) {
        const [, rotulo = '', num = '', fecha = '', resumen = ''] = celdasDe(tr)
        const categoria = /Disponible en:\s*([^]{0,80}?)\s*Acciones/.exec(tr.text())?.[1] ?? ''
        const epigrafe = limpio(tr.find('.block-paragraph')) || resumen
        return (rotulo || epigrafe) && !/^administrativo$/i.test(categoria.trim()) ? { tipo: rotulo, numero: num, anio: primerAnio(fecha), epigrafe } : null
      },
    })
    return { items: filtrarPorTipo(actos, tipo) }
  },
})

const EUREKA = 'https://www.anla.gov.co/wanla/eureka/'

export const TEMAS_ANLA = ['leyes', 'licencia-ambiental', 'biodiversidad', 'cambio-climatico', 'consulta-previa', 'impacto-ambiental', 'participacion-ciudadana'] as const
export type SeccionAnla = (typeof TEMAS_ANLA)[number]

export type EntradaAnla = {
  readonly titulo: string
  readonly cita: string
  readonly desmentida: string
  readonly resumen: string
  readonly url: string
}

export const temaAnlaDe = (tema: string): SeccionAnla | undefined => {
  const clave = paraComparar(tema).replace(/[\s_]+/g, '-')
  return TEMAS_ANLA.find((x) => x === clave)
}

const CITAS = /\b(Ley|Decreto(?:\s*[–—-]?\s*Ley)?|Resoluci[óo]n|Acuerdo|Circular)\s+(\d[\d.]*)\s+de\s+(\d{4})\b/gi

/** La cita del resumen que contradice a la del título: mismo tipo y año, otro número. */
function desmentidaDe(cita: string, resumen: string): string {
  const clase = (s = ''): string => paraComparar(s).replace(/[^a-z]/g, '')
  const [propia] = cita.matchAll(CITAS)
  const otra = propia && [...resumen.matchAll(CITAS)].find((m) => m[3] === propia[3] && m[2] !== propia[2] && clase(m[1]) === clase(propia[1]))
  return otra ? colapsarEspacios(`${otra[1]} ${otra[2]} de ${otra[3]}`) : ''
}

export const listarEureka = leerUnaVez(async (seccion: SeccionAnla, desde: number): Promise<{ items: EntradaAnla[]; siguiente: number | null }> => {
  const url = conTexto(`${EUREKA}${seccion === 'leyes' ? 'normativa/leyes' : `articulos-relacionados-${seccion}`}`, { start: desde ? String(desde) : '' })
  const pagina = cargar((await pedirOk('Eureka (ANLA)', url)).cuerpo)
  const articulos = pagina.find('div.article, [itemprop=blogPost], ul.com-tags-tag__category > li')
  if (!articulos.length) {
    throw new CanarioError(`la sección "${seccion}" de Eureka no devolvió entradas con ninguna de sus dos plantillas (blog y etiqueta): su HTML cambió. Es esta sección, no todo el portal: otras secciones pueden seguir respondiendo, pruébalas antes de dar ANLA por caída`)
  }
  const items = articulos.mapa(($e): EntradaAnla | null => {
    const titulo = limpio($e.find('.article-header, h1, h2, h3').first()) || limpio($e.find('a').first())
    if (!titulo) return null
    const cita = (/\bDecreto\s*[–—-]\s*Ley\s+\d[\d.]*\s+de\s+\d{4}/i.exec(titulo) ?? /\b(?:Ley|Decreto(?:\s+(?:Ley|Legislativo))?|Resoluci[óo]n|Acuerdo|Circular)\s+\d[\d.]*\s+de\s+\d{4}/i.exec(titulo))?.[0] ?? ''
    const resumen = (limpio($e.find('.article-introtext')) || limpio($e).slice(titulo.length)).slice(0, 400).trim()
    const limpia = cita.replace(/\s*[–—-]\s*/, ' ')
    return { titulo, cita: limpia, desmentida: desmentidaDe(limpia, resumen), resumen, url: new URL($e.find('a[href]').attr('href') ?? url, EUREKA).toString() }
  })
  const saltos = pagina.find('a[href*="start="]').mapa((a) => Number(new URL(a.attr('href')!, EUREKA).searchParams.get('start'))).filter((n) => n > desde)
  return { items, siguiente: saltos.length ? Math.min(...saltos) : null }
})

const PAGINAS_EUREKA = 25
const PLAZO_EUREKA_MS = 60_000

const palabrasDe = (s: string): string[] => paraComparar(s).replace(/(\d)\.(?=\d{3})/g, '$1').split(/[^a-z0-9]+/).filter(Boolean)

function contienePalabras(e: EntradaAnla, pedidas: ReadonlyArray<string>): boolean {
  const propias = palabrasDe(`${e.titulo} ${e.resumen}`)
  return pedidas.every((w) => (/^\d+$/.test(w) ? propias.includes(w) : propias.some((p) => p.startsWith(w))))
}

function actoDeEureka(e: EntradaAnla): ActoSectorial {
  const { tipo = '', numero = '', anio = '' } = identidadDeTitulo(e.cita) ?? {}
  return acto({ tipo, numero, anio, titulo: e.titulo, epigrafe: `${e.desmentida && `El título dice «${e.cita}» y su resumen «${e.desmentida}». `}${e.resumen}`, url: e.url })
}

export const anla = regulador({
  id: 'anla',
  nombre: 'ANLA (Eureka)',
  portal: 'https://www.anla.gov.co/eureka/',
  cobertura: 'Normativa ambiental y de licenciamiento organizada por secciones temáticas de Eureka.',
  limitaciones: 'Eureka agrupa por tema y no publica estado de vigencia; los temas se listan, no se leen enteros.',
  notaDeBusqueda: 'Eureka solo agrupa la normativa de licenciamiento ambiental; se recorre su listado de leyes página a página.',
  async buscar({ texto = '', tipo, anio, limite }) {
    const filtra = Boolean(texto || tipo || anio)
    const pedidas = texto ? sinVacias(palabrasDe(texto)) : []
    const tope = Date.now() + PLAZO_EUREKA_MS
    const items: ActoSectorial[] = []
    let desde: number | null = 0
    let leidas = 0
    while (desde !== null && leidas < (filtra ? PAGINAS_EUREKA : 1) && (!filtra || items.length < limite) && Date.now() < tope) {
      const pagina: Awaited<ReturnType<typeof listarEureka>> = await listarEureka('leyes', desde)
      const utiles = pagina.items.filter((e) => contienePalabras(e, pedidas) && esDelAnio(identidadDeTitulo(e.cita), { anio })).map(actoDeEureka)
      items.push(...filtrarPorTipo(utiles, tipo))
      leidas++
      desde = pagina.siguiente
    }
    const nota =
      filtra && desde === null
        ? `se leyeron las ${leidas} páginas del listado de leyes.`
        : !filtra || items.length >= limite
          ? `se leyeron ${leidas} página(s) del listado de leyes; hay más: sube limite o afina las palabras.`
          : leidas >= PAGINAS_EUREKA
            ? `consulta parcial: se leyeron ${leidas} páginas, el tope del recorrido; afina las palabras.`
            : `consulta parcial: el portal tardó y se agotó el plazo tras ${leidas} página(s); repite la consulta o afina las palabras.`
    return { items: filtra ? items.slice(0, limite) : items, nota }
  },
})
