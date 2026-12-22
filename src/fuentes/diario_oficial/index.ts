import type { Nodo } from '../../nucleo/html/index.ts'
import { pedir, type Opciones, type Respuesta } from '../../nucleo/http/index.ts'
import { RespuestaCortada } from '../../nucleo/http/transporte.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../nucleo/parse/texto.ts'

export const BASE = 'https://svrpubindc.imprenta.gov.co/diario/index.xhtml'
export const MAXIMO = 50
const POR_PAGINA = 10
const TABLA = 'dtbDiariosOficiales'

export const TIPOS = {
  ACTA: '10',
  ACUERDO: '16',
  AUTO: '17',
  AVISO: '15',
  CIRCULAR: '13',
  CONCEPTO: '08',
  CONTRATOS: '33',
  DECRETO: '02',
  DIRECTIVA: '07',
  EDICTO: '05',
  EXTRACTOS: '47',
  LEY: '01',
  'LICITACIÓN': '11',
  'OBJECIÓN': '06',
  OTROS: '9999',
  PROYECTO: '2708',
  'PROYECTO DE ACTO LEGISLATIVO': '39',
  'RESOLUCIÓN': '03',
  'RESOLUCIÓN EJECUTIVA': '04',
} as const

type Diario = { readonly numero: string; readonly tipoEdicion: string; readonly fecha: string }
type Filtros = { readonly numero?: string; readonly desde?: string; readonly hasta?: string; readonly tipo?: keyof typeof TIPOS; readonly numeroNorma?: string; readonly limite: number }
export type Resultado = { readonly items: ReadonlyArray<Diario>; readonly total: number }
type Campos = Record<string, string>

/** Pide y, si el portal cortó la respuesta a la mitad, lo intenta una vez más. */
async function pedirConReintento(url: string, opciones?: Opciones): Promise<Respuesta> {
  try {
    return await pedir(url, opciones)
  } catch (e) {
    if (!(e instanceof RespuestaCortada)) throw e
    return pedir(url, opciones)
  }
}

const esBoton = (n: Nodo): boolean => n.nombre === 'button' || (n.nombre === 'input' && /^(?:submit|button|image|reset)$/i.test(n.attr('type') ?? ''))

function valorDe(n: Nodo): string {
  if (n.nombre !== 'select') return n.attr('value') ?? ''
  return n.find('option[selected]').attr('value') ?? n.find('option').attr('value') ?? ''
}

function formularioDe(html: string): { readonly url: string; readonly campos: Campos } {
  const pagina = cargar(html)
  const form = pagina.find('form#frmConDiario')
  if (!form.length) throw new CanarioError('la consulta del Diario Oficial ya no trae el formulario frmConDiario')
  if (!pagina.find(`#${TABLA}`).length) throw new CanarioError(`la consulta del Diario Oficial ya no trae la tabla ${TABLA}`)
  const campos: Campos = {}
  form.find('[name]').cada((n) => {
    const nombre = n.attr('name')
    if (nombre && !esBoton(n)) campos[nombre] = valorDe(n)
  })
  return { url: new URL(form.attr('action') ?? '', BASE).toString(), campos }
}

const filasDe = (pagina: Nodo): Diario[] =>
  pagina.find('tr[data-ri]').mapa((tr) => {
    const campo = (sufijo: string): string => colapsarEspacios(tr.find(`label[id$=":${sufijo}"]`).first().text())
    const numero = campo('numeroDiario')
    return numero ? { numero, tipoEdicion: campo('tipoEdicion'), fecha: campo('fechaDiario') } : undefined
  })

function resultadoDe(html: string): Resultado & { readonly viewState: string } {
  const pagina = cargar(html)
  if (!pagina.find(`#${TABLA}`).length) throw new CanarioError(`la respuesta del Diario Oficial ya no trae la tabla ${TABLA}`)
  const declarado = /de\s+([\d.]+)/.exec(colapsarEspacios(pagina.find(`[id$="${TABLA}_paginator_top"] .ui-paginator-current`).first().text()))?.[1]
  if (!declarado) throw new CanarioError('la respuesta del Diario Oficial ya no trae el paginador de la tabla')
  const total = Number(declarado.replace(/\./g, ''))
  const items = filasDe(pagina)
  if (total && !items.length) throw new CanarioError(`el Diario Oficial dice tener ${total} registro(s) pero no se pudo leer ninguna fila (cambiaron las etiquetas de la tabla)`)
  return { items, total, viewState: pagina.find('input[name="javax.faces.ViewState"]').attr('value') ?? '' }
}

function filasDelParcial(xml: string): Diario[] {
  const m = new RegExp(`<update id="${TABLA}"><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></update>`).exec(xml)
  if (!m) throw new CanarioError('el paginador del Diario Oficial ya no devuelve el fragmento de la tabla')
  return filasDe(cargar(m[1]!))
}

const paginador = (viewState: string, primera: number): Campos => ({
  'javax.faces.ViewState': viewState,
  'javax.faces.partial.ajax': 'true',
  'javax.faces.source': TABLA,
  'javax.faces.partial.execute': TABLA,
  'javax.faces.partial.render': TABLA,
  'javax.faces.behavior.event': 'page',
  'javax.faces.partial.event': 'page',
  [`${TABLA}_pagination`]: 'true',
  [`${TABLA}_first`]: String(primera),
  [`${TABLA}_rows`]: String(POR_PAGINA),
  [`${TABLA}_skipChildren`]: 'true',
  [`${TABLA}_encodeFeature`]: 'true',
  [TABLA]: TABLA,
})

const camposDeFiltro = ({ numero, desde, hasta, tipo, numeroNorma }: Filtros): Campos => ({
  ...(numero && { numeroDiarioOf: numero }),
  ...(desde && { fechaInicial_input: desde }),
  ...(hasta && { fechaFinal_input: hasta }),
  ...(tipo && { tipoNorma_input: TIPOS[tipo] }),
  ...(numeroNorma && { numeroNorma }),
})

/** Los diarios publicados que cumplen los filtros, del más reciente al más antiguo. */
export async function buscar(f: Filtros): Promise<Resultado> {
  const inicio = await pedirConReintento(BASE, { abreSesion: true })
  if (inicio.status !== 200) throw new Error(`La consulta del Diario Oficial respondió ${inicio.status} al pedir ${BASE}.`)
  const { url, campos } = formularioDe(inicio.cuerpo)
  const filtros = { ...campos, ...camposDeFiltro(f) }
  const enviar = (accept: string, cabeceras: Campos, cuerpo: Campos): Promise<Respuesta> =>
    pedirConReintento(url, { accept, cabeceras: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: inicio.cookies, ...cabeceras }, cuerpo: new URLSearchParams(cuerpo).toString() })

  const r = await enviar('text/html,*/*', {}, { ...filtros, btnBuscar: '' })
  if (r.status !== 200) throw new Error(`La búsqueda en el Diario Oficial respondió ${r.status}.`)
  const { items, total, viewState } = resultadoDe(r.cuerpo)
  const salida = [...items]
  for (let primera = POR_PAGINA; salida.length < Math.min(f.limite, total) && primera < total; primera += POR_PAGINA) {
    const ajax = { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'Faces-Request': 'partial/ajax', 'X-Requested-With': 'XMLHttpRequest' }
    const p = await enviar('text/xml,*/*', ajax, { ...filtros, ...paginador(viewState, primera) })
    if (p.status !== 200) throw new Error(`El paginador del Diario Oficial respondió ${p.status}.`)
    const mas = filasDelParcial(p.cuerpo)
    if (!mas.length) break
    salida.push(...mas)
  }
  return { items: salida.slice(0, f.limite), total }
}
