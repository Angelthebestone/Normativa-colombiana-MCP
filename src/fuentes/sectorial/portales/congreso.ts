import { Memoria, TTL_BUSQUEDA_MS } from '../../../nucleo/cache/memoria.ts'
import { cuerpoDeBytes } from '../../../nucleo/documento/lectura.ts'
import { fechaDmy } from '../../../nucleo/fecha.ts'
import { exigirOrigen, pedir, pedirBytes } from '../../../nucleo/http/index.ts'
import { CABECERAS_PARCIAL, camposDePagina, camposDeTabla, tablaDeParcial } from '../../../nucleo/http/formularios.ts'
import { CanarioError, exigir } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { paraComparar } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial, acto, celdasDe, porAnio } from '../adaptador.ts'

const IMPRENTA = 'https://svrpubindc.imprenta.gov.co'
const PORTAL = `${IMPRENTA}/senado/index.xhtml`
const TABLA = 'formResumen:dataTableResumen'
// La Imprenta tarda entre 6 y 30 s en la primera página (medido tres veces el 2026-12-25).
const PLAZO = 90_000
// Un número de gaceta se repite una vez por año: 100 filas los traen todos (la 173 tiene 26).
const FILAS = 100
const PEDIDO = /^(\d{1,5})(?:\s*(?:\/|de)\s*(\d{4}))?$/

type Fila = { readonly numero: string; readonly camara: string; readonly fecha: string; readonly indice: string }
type Sesion = { readonly url: string; readonly cookies: string; vista: string }

const origen = { nombre: 'la Gaceta del Congreso', dominios: [IMPRENTA] }

function filasDe(html: string): Fila[] {
  const filas = cargar(html).find('tr[data-ri]').mapa((tr): Fila => {
    const [numero = '', camara = '', dia = ''] = celdasDe(tr)
    return { numero, camara, fecha: fechaDmy(dia), indice: tr.attr('data-ri') ?? '' }
  })
  if (filas.some((f) => !f.numero || !f.fecha)) throw new CanarioError('las filas de la Gaceta del Congreso ya no traen número y fecha')
  if (!filas.length && !html.includes('ui-datatable-empty-message')) throw new CanarioError(`la Gaceta del Congreso ya no trae la tabla ${TABLA}`)
  return filas
}

async function abrir(): Promise<{ sesion: Sesion; html: string }> {
  const r = await pedir(PORTAL, { abreSesion: true, plazo: PLAZO })
  if (r.status !== 200) throw new Error(`La Gaceta del Congreso respondió ${r.status} al abrir ${PORTAL}.`)
  const pagina = cargar(r.cuerpo)
  const accion = pagina.find('form#formResumen').attr('action')
  const vista = pagina.find('input[name="javax.faces.ViewState"]').attr('value')
  if (!accion || !vista) throw new CanarioError('la Gaceta del Congreso ya no trae el formulario formResumen')
  return { sesion: { url: exigirOrigen(origen, new URL(accion, PORTAL).toString()), cookies: r.cookies, vista }, html: r.cuerpo }
}

async function parcial(s: Sesion, evento: 'filter' | 'page', campos: Record<string, string>): Promise<{ filas: Fila[]; total?: number }> {
  const cuerpo = new URLSearchParams({ formResumen: 'formResumen', ...camposDeTabla({ tabla: TABLA, evento, vista: s.vista }), ...campos }).toString()
  const r = await pedir(s.url, { cuerpo, plazo: PLAZO, abreSesion: true, cabeceras: { Cookie: s.cookies, ...CABECERAS_PARCIAL } })
  if (r.status !== 200) throw new CanarioError(`la Gaceta del Congreso no devolvió la tabla al filtrar (HTTP ${r.status})`)
  const tabla = tablaDeParcial(r.cuerpo, TABLA, 'la Gaceta del Congreso')
  s.vista = /<update id="[^"]*ViewState[^"]*"><!\[CDATA\[([\s\S]*?)\]\]>/.exec(r.cuerpo)?.[1] ?? s.vista
  const total = /totalRecords["']?:\s*(\d+)/.exec(r.cuerpo)?.[1]
  return { filas: filasDe(tabla), total: total === undefined ? undefined : Number(total) }
}

/** Las gacetas con ese número, de la más reciente a la más antigua. Con `fecha` basta el filtro: el botón de descarga falla tras paginar (medido el 2026-12-25). */
async function conNumero(numero: string, fecha?: string): Promise<{ sesion: Sesion; filas: Fila[] }> {
  const { sesion } = await abrir()
  const dia = fecha?.split('-').reverse().join('/') ?? ''
  const filtro = { [`${TABLA}:j_idt11:filter`]: numero, [`${TABLA}:j_idt14_input`]: '', [`${TABLA}:calFechaGaceta_input`]: dia, [`${TABLA}:j_idt20:filter`]: '' }
  let r = await parcial(sesion, 'filter', { ...filtro, [`${TABLA}_filtering`]: 'true' })
  if (!fecha && (r.total ?? 0) > r.filas.length) {
    r = await parcial(sesion, 'page', { ...filtro, ...camposDePagina(TABLA, 0, FILAS) })
  }
  if (r.filas.some((f) => f.numero !== numero)) throw new CanarioError('el filtro por número de la Gaceta del Congreso ya no filtra')
  return { sesion, filas: r.filas }
}

const camaraCorta = (camara: string): string => paraComparar(camara).split(' ')[0] ?? ''

const urlDe = (f: Fila): string => `${PORTAL}#${new URLSearchParams({ gaceta: f.numero, fecha: f.fecha, camara: camaraCorta(f.camara) })}`

const actoDe = (f: Fila): ActoSectorial =>
  acto({ tipo: 'Gaceta', numero: f.numero, anio: f.fecha.slice(0, 4), fecha: f.fecha, epigrafe: `Gaceta del Congreso ${f.numero}, ${f.camara}, publicada el ${f.fecha}`, url: urlDe(f) })

type Edicion = { readonly numero: string; readonly fecha: string; readonly camara: string }

// El botón de descarga depende de la sesión: el PDF se guarda un rato para no pedirlo dos veces.
const descargadas = new Memoria<{ readonly fila: Fila; readonly datos: Buffer }>({ entradas: 4, peso: 32 * 1024 * 1024, medir: (g) => g.datos.length })

async function pdfDeGaceta({ numero, fecha, camara }: Edicion, clave: string): Promise<{ readonly fila: Fila; readonly datos: Buffer }> {
  const guardada = descargadas.obtener(clave)
  if (guardada) return guardada
  const { sesion, filas } = await conNumero(numero, fecha)
  const fila = filas.find((f) => f.fecha === fecha && camaraCorta(f.camara) === camara)
  exigir(fila, `La Imprenta no lista la gaceta ${numero} del ${fecha} de "${camara}". ${filas.length ? `Ese día: ${filas.map((f) => urlDe(f)).join(', ')}.` : 'Comprueba número y fecha con una lista de institucion="gaceta_congreso".'}`)
  const cuerpo = new URLSearchParams({ formResumen: 'formResumen', 'javax.faces.ViewState': sesion.vista, [`${TABLA}:${fila.indice}:btnDescargarPdf`]: '' }).toString()
  const { status, datos } = await pedirBytes(sesion.url, { cuerpo, cabeceras: { 'Content-Type': CABECERAS_PARCIAL['Content-Type'], Cookie: sesion.cookies }, plazo: 180_000 })
  if (status !== 200 || datos.subarray(0, 5).toString('latin1') !== '%PDF-') {
    // Con algunas gacetas antiguas devuelve la misma tabla en vez del fichero.
    if (status === 200 && datos.includes(TABLA)) throw new Error(`La Imprenta no entrega el PDF de la gaceta ${numero} del ${fecha}: su botón de descarga devuelve la tabla (medido en la 173 de 2003). Pídela a la Imprenta o búscala en ${PORTAL}.`)
    throw new CanarioError(`la descarga de la gaceta ${numero} no devolvió un PDF (HTTP ${status})`)
  }
  return descargadas.poner(clave, { fila, datos }, TTL_BUSQUEDA_MS)
}

export const gacetaCongreso = regulador({
  id: 'gaceta_congreso',
  nombre: 'Gaceta del Congreso (Imprenta Nacional)',
  cobertura: 'Consulta las Gacetas del Congreso (proyectos de ley, ponencias, actas y textos aprobados) por número, con descarga de su PDF para leerlo.',
  limitaciones: 'Se busca por número (palabras="173" o "173/2003"); sin número lista las 10 más recientes. No busca dentro del texto de las gacetas ni por proyecto. El enlace abre el buscador de la Imprenta, que no publica un enlace estable por gaceta. El portal es lento y no entrega el fichero de algunas gacetas antiguas. No afirma vigencia: una gaceta recoge trámite, no la ley vigente.',
  portal: PORTAL,
  sola: true,
  async buscar({ texto, numero, anio, limite }) {
    const crudo = (numero ?? texto)?.trim()
    if (!crudo) {
      const filas = filasDe((await abrir()).html)
      return { items: porAnio(filas.map(actoDe), anio).slice(0, limite), nota: 'Sin número se leen solo las 10 gacetas más recientes.' }
    }
    const [, buscado, anioEscrito] = PEDIDO.exec(crudo) ?? []
    exigir(buscado, `La Gaceta del Congreso se consulta por su número: palabras="173" o "173/2003". «${crudo}» no lo es.`)
    const items = porAnio((await conNumero(buscado)).filas.map(actoDe), anio ?? anioEscrito)
    return { items: items.slice(0, limite), total: items.length }
  },
  async leer(pedida) {
    const url = exigirOrigen(gacetaCongreso, pedida)
    const p = new URLSearchParams(new URL(url).hash.slice(1))
    const [numero, fecha, camara] = [p.get('gaceta') ?? '', p.get('fecha') ?? '', p.get('camara') ?? '']
    exigir(/^\d{1,5}$/.test(numero) && /^\d{4}-\d{2}-\d{2}$/.test(fecha), `La ref de una gaceta es la que da la lista de institucion="gaceta_congreso": «${pedida}» no la es.`)
    const { fila, datos } = await pdfDeGaceta({ numero, fecha, camara }, pedida)
    // Sin `urlPdf`: el enlace no baja el PDF, así que no se puede entregar un escaneo por páginas.
    const { urlPdf: _, sinTexto, ...resto } = cuerpoDeBytes(datos, url)
    return {
      titulo: `Gaceta del Congreso ${numero}, ${fila.camara}, ${fecha}`,
      url,
      ficha: [`Publicada: ${fecha}`, `Cámara: ${fila.camara}`],
      ...resto,
      original: async () => (await pdfDeGaceta({ numero, fecha, camara }, pedida)).datos,
      sinTexto: sinTexto && `La gaceta ${numero} es un PDF sin texto extraíble: descárgala por su número en ${PORTAL}.`,
    }
  },
})
