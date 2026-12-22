import { fechaEscrita, primerAnio } from '../../../nucleo/fecha.ts'
import { exigirOrigen, pedir, pedirBytes, type Respuesta } from '../../../nucleo/http/index.ts'
import { enBloquesDeLineas } from '../../../nucleo/norma/documento.ts'
import { CanarioError, exigir } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, decodificarEntidades, paraComparar } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial } from '../adaptador.ts'
import { actosDe, celdasDe, porTexto } from '../listado.ts'
import { entradasZip, leerEntradaZip } from '../../../nucleo/documento/zip.ts'

const BASE = 'https://sipi.sic.gov.co/sipi'
const PORTAL = `${BASE}/Extra/Default.aspx`
const PREFIJO_XLSX = '\\\\WPFS01\\SwordDocs\\SharedFolder\\Journal\\'
const PUBLICACIONES: ReadonlyArray<readonly [RegExp, string, string]> = [
  [/patente|modelo|trazado|invencion/, '2', 'Patentes / Trazados'],
  [/diseno|industrial/, '3', 'Diseños Industriales'],
  [/^/, '1', 'Signos Distintivos'],
]

type Sesion = { readonly url: string; readonly html: string }

/** Una visita con cookies a los formularios WebForms de SIPI, que solo responden dentro de su sesión. */
function abrirSesion() {
  const galletas = new Map<string, string>()

  async function pedirEnSesion(url: string, cabeceras: Record<string, string> = {}, cuerpo?: string): Promise<Respuesta> {
    const Cookie = [...galletas].map(([k, v]) => `${k}=${v}`).join('; ')
    const r = await pedir(url, { plazo: 25_000, cabeceras: { ...(Cookie ? { Cookie } : {}), ...cabeceras }, cuerpo, abreSesion: true })
    for (const par of r.cookies.split('; ')) if (par.indexOf('=') > 0) galletas.set(par.slice(0, par.indexOf('=')), par.slice(par.indexOf('=') + 1))
    return r
  }

  async function seguir(url: string, primera: Promise<Respuesta>): Promise<Sesion> {
    let [actual, r] = [url, await primera]
    for (let i = 0; i < 4 && r.status >= 300 && r.status < 400; i++) {
      actual = exigirOrigen(sicGaceta, new URL(r.cabeceras['location'] ?? PORTAL, actual).toString())
      r = await pedirEnSesion(actual)
    }
    if (r.status !== 200) throw new Error(`SIPI (SIC) respondió ${r.status} al abrir la Gaceta.`)
    return { url: actual, html: r.cuerpo }
  }

  async function enviar({ url, html }: Sesion, destino: string, campos: Record<string, string>): Promise<Sesion> {
    const pagina = cargar(html)
    const accion = exigirOrigen(sicGaceta, new URL(pagina.find('form').attr('action') || url, url).toString())
    const formulario = new URLSearchParams()
    pagina.find('input[name], select[name]').cada((c) => {
      if (/submit|button|checkbox/i.test(c.attr('type') ?? '')) return
      formulario.set(c.attr('name')!, c.nombre === 'select' ? '-1' : (c.attr('value') ?? ''))
    })
    for (const [k, v] of Object.entries({ __EVENTTARGET: `ctl00$MainContent$${destino}`, __EVENTARGUMENT: '', ...campos })) formulario.set(k, v)
    return seguir(accion, pedirEnSesion(accion, { 'Content-Type': 'application/x-www-form-urlencoded', Referer: url }, formulario.toString()))
  }

  return { abrir: () => seguir(PORTAL, pedirEnSesion(PORTAL)), enviar }
}

function extraer(html: string, publicacion: string): ActoSectorial[] {
  const pagina = cargar(html)
  const contador = pagina.find('#MainContent_h3NrResults').text().trim()
  if (!contador) throw new CanarioError('SIPI (Gaceta de Propiedad Industrial) ya no devuelve #MainContent_h3NrResults')
  const actos = actosDe({ raiz: pagina }, {
    filas: pagina.find('#MainContent_gvDummies tr'),
    base: BASE,
    repetidos: true,
    enlace: (tr) => tr.find('input[ppath], input[pPath]').attr('ppath'),
    url: (ruta) => `${BASE}/Save.ashx?p=${encodeURIComponent(`${PREFIJO_XLSX}${ruta}`)}&m=0&i=0`,
    leer(tr) {
      const [numero, dia = ''] = celdasDe(tr)
      const fecha = fechaEscrita(dia) || primerAnio(dia)
      return numero ? { tipo: 'Gaceta', numero, anio: fecha.slice(0, 4), fecha, epigrafe: `Gaceta de la Propiedad Industrial N° ${numero} (${publicacion}, ${dia})` } : null
    },
  })
  if (Number(/\d+/.exec(contador)?.[0]) > 0 && !actos.length) throw new CanarioError('la Gaceta SIPI anuncia resultados pero la tabla no trae filas con número y ruta Excel')
  return actos
}

const deExcel = (s: string): string => decodificarEntidades(s).replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))

const textosCompartidos = (xml: string): string[] =>
  [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((si) => colapsarEspacios([...si[1]!.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => deExcel(t[1]!)).join('')))

const columnaDe = (atributos: string): number | undefined => {
  const letras = /\br="([A-Z]+)\d+"/.exec(atributos)?.[1]
  return letras ? [...letras].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1 : undefined
}

function filasDeHoja(xml: string, compartidos: ReadonlyArray<string>): string[] {
  return [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].flatMap(([, contenido = '']) => {
    const fila: string[] = []
    let siguiente = 0
    for (const [, atributos = '', dentro = ''] of contenido.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const columna = columnaDe(atributos) ?? siguiente
      siguiente = columna + 1
      const valor = (/<v>([\s\S]*?)<\/v>/.exec(dentro) ?? /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/.exec(dentro))?.[1] ?? ''
      const texto = colapsarEspacios(dentro && /\bt="s"/.test(atributos) ? (compartidos[Number(valor)] ?? '') : deExcel(valor))
      if (texto) fila[columna] = texto
    }
    return fila.length ? [Array.from(fila, (celda) => celda ?? '').join(' | ')] : []
  })
}

async function leerLibro(datos: Buffer): Promise<string[][]> {
  try {
    const entradas = entradasZip(datos)
    const xmlDe = async (nombre: string): Promise<string> => new TextDecoder().decode(await leerEntradaZip(datos, entradas.get(nombre)!))
    const compartidos = entradas.has('xl/sharedStrings.xml') ? textosCompartidos(await xmlDe('xl/sharedStrings.xml')) : []
    const hojas = [...entradas.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()
    return await Promise.all(hojas.map(async (h) => filasDeHoja(await xmlDe(h), compartidos)))
  } catch (e) {
    throw new CanarioError(`el .xlsx de la Gaceta SIPI no se pudo leer: ${(e as Error).message}`)
  }
}

export const sicGaceta = regulador({
  id: 'sic_gaceta',
  nombre: 'SIC Gaceta de la Propiedad Industrial (SIPI)',
  cobertura: 'Consulta las ediciones publicadas de la Gaceta de la Propiedad Industrial en SIPI (Signos Distintivos, Patentes/Trazados y Diseños Industriales) y lee sus cuadros Excel (.xlsx) mediante descarga oficial Save.ashx.',
  limitaciones: 'Hay que indicar anio o el número de la gaceta en palabras; con otras palabras filtra en local por el texto visible de la edición (dominio, número y fecha), no por el contenido de los cuadros. Cada descarga Excel cubre una edición completa en texto tabular extraído en memoria (las imágenes de signos se omiten). No afirma vigencia ni concesión definitiva.',
  portal: PORTAL,
  async buscar({ texto = '', tipo = '', anio, limite }) {
    const numero = /^\d+$/.test(texto) ? texto : ''
    exigir(anio || numero, 'La Gaceta de la SIC se consulta por año o por número de edición: indica anio, o el número de la gaceta en palabras.')
    const sesion = abrirSesion()
    const buscador = await sesion.enviar(await sesion.abrir(), 'lnkRegistryActivitySearch', {})
    const pista = paraComparar(`${tipo} ${texto}`)
    const [, codigo, publicacion] = PUBLICACIONES.find(([re]) => re.test(pista))!
    const { html } = await sesion.enviar(buscador, 'lnkbtnJournalSearch', {
      ctl00$MainContent$ddlDomain: codigo,
      ...(numero ? { ctl00$MainContent$txtJounalNb: numero } : {}),
      ...(anio ? { ctl00$MainContent$txtActivityStart: `01/01/${anio}`, ctl00$MainContent$txtActivityEnd: `31/12/${anio}` } : {}),
    })
    const extraidas = extraer(html, publicacion)
    const items = numero ? extraidas : porTexto(extraidas, texto)
    return { items: items.slice(0, limite), total: items.length }
  },
  async leer(pedida) {
    const url = exigirOrigen(sicGaceta, pedida)
    const { status, datos } = await pedirBytes(url, { plazo: 60_000 })
    if (status !== 200) throw new Error(`La Gaceta SIPI respondió ${status} al descargar ${url}.`)
    const hojas = await leerLibro(datos)
    if (!hojas.length) throw new CanarioError('el .xlsx de la Gaceta SIPI no contiene hojas de cálculo')
    const filas = hojas.flat()
    const numero = /([^\\/]*)$/.exec(new URL(url).searchParams.get('p') ?? '')?.[1]?.match(/^\d{3,4}/)?.[0]
    return { titulo: `Gaceta de la Propiedad Industrial ${numero ?? 'SIPI'} (.xlsx)`, url, ficha: [`Hojas extraídas: ${hojas.length}`, `Filas tabulares: ${filas.length}`], texto: enBloquesDeLineas(filas) }
  },
})
