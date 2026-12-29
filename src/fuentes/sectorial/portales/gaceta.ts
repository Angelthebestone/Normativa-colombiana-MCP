import { fechaEscrita, primerAnio } from '../../../nucleo/fecha.ts'
import { exigirOrigen, pedirBytes } from '../../../nucleo/http/index.ts'
import { enBloquesDeLineas } from '../../../nucleo/norma/documento.ts'
import { CanarioError, exigir } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { paraComparar } from '../../../nucleo/parse/texto.ts'
import { sesionWebForms } from '../../../nucleo/http/formularios.ts'
import { regulador, type ActoSectorial, actosDe, celdasDe, porTexto } from '../adaptador.ts'
import { hojasXlsx } from '../../../nucleo/documento/xlsx.ts'

const BASE = 'https://sipi.sic.gov.co/sipi'
const PORTAL = `${BASE}/Extra/Default.aspx`
const PREFIJO_XLSX = '\\\\WPFS01\\SwordDocs\\SharedFolder\\Journal\\'
const BUSCAR = 'ctl00$MainContent$lnkbtnJournalSearch'
const POR_PAGINA = 'ctl00$MainContent$gvDummies$ctl13$ctl10'
const PUBLICACIONES: ReadonlyArray<readonly [RegExp, string, string]> = [
  [/patente|modelo|trazado|invencion/, '2', 'Patentes / Trazados'],
  [/diseno|industrial/, '3', 'Diseños Industriales'],
  [/^/, '1', 'Signos Distintivos'],
]

function extraer(html: string, publicacion: string): { readonly actos: ActoSectorial[]; readonly total: number } {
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
      return numero ? { tipo: `Gaceta de ${publicacion}`, numero, anio: fecha.slice(0, 4), fecha, epigrafe: `Gaceta de la Propiedad Industrial N° ${numero} (${publicacion}, ${dia})` } : null
    },
  })
  if (Number(/\d+/.exec(contador)?.[0]) > 0 && !actos.length) throw new CanarioError('la Gaceta SIPI anuncia resultados pero la tabla no trae filas con número y ruta Excel')
  return { actos, total: Number(/\d+/.exec(contador)?.[0] ?? actos.length) }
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
    const sesion = sesionWebForms(sicGaceta, PORTAL)
    const buscador = await sesion.enviar(await sesion.abrir(), 'ctl00$MainContent$lnkRegistryActivitySearch')
    const pista = paraComparar(`${tipo} ${texto}`)
    const [, codigo, publicacion] = PUBLICACIONES.find(([re]) => re.test(pista))!
    const filtros = {
      ctl00$MainContent$ddlDomain: codigo,
      ...(numero ? { ctl00$MainContent$txtJounalNb: numero } : {}),
      ...(anio ? { ctl00$MainContent$txtActivityStart: `01/01/${anio}`, ctl00$MainContent$txtActivityEnd: `31/12/${anio}` } : {}),
    }
    const pantalla = await sesion.enviar(buscador, BUSCAR, filtros)
    const { actos: primeros, total } = extraer(pantalla.html, publicacion)
    const quiero = texto && !numero ? total : Math.min(limite, total)
    let actos = primeros
    if (actos.length < quiero) {
      // «Page$2» devuelve a la portada; ampliar la página vacía la tabla hasta que se repite la búsqueda (medido el 2026-12-26).
      const ampliada = await sesion.enviar(pantalla, POR_PAGINA, { ...filtros, [POR_PAGINA]: '200' })
      actos = extraer((await sesion.enviar(ampliada, BUSCAR, filtros)).html, publicacion).actos
    }
    // El tipo pedido elige la publicación en el portal; el rótulo se escribe con él para que nadie la descarte después.
    const suyos = (numero ? actos : porTexto(actos, texto)).map((a) => (tipo ? { ...a, titulo: `Gaceta ${a.numero} de ${a.anio} (${publicacion})`, tipo } : a))
    return { items: suyos.slice(0, limite), total: texto && !numero ? suyos.length : total }
  },
  async leer(pedida) {
    const url = exigirOrigen(sicGaceta, pedida)
    const { status, datos } = await pedirBytes(url, { plazo: 60_000 })
    if (status !== 200) throw new Error(`La Gaceta SIPI respondió ${status} al descargar ${url}.`)
    const hojas = await hojasXlsx(datos, 'el .xlsx de la Gaceta SIPI')
    if (!hojas.length) throw new CanarioError('el .xlsx de la Gaceta SIPI no contiene hojas de cálculo')
    const filas = hojas.flat().map((fila) => fila.join(' | '))
    const numero = /([^\\/]*)$/.exec(new URL(url).searchParams.get('p') ?? '')?.[1]?.match(/^\d{3,4}/)?.[0]
    return { titulo: `Gaceta de la Propiedad Industrial ${numero ?? 'SIPI'} (.xlsx)`, url, original: async () => (await pedirBytes(url, { plazo: 60_000 })).datos, ficha: [`Hojas extraídas: ${hojas.length}`, `Filas tabulares: ${filas.length}`], texto: enBloquesDeLineas(filas) }
  },
})
