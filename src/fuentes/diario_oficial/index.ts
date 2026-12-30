import type { DescriptorFuente } from '../../nucleo/dominios/portal.ts'
import type { Nodo } from '../../nucleo/html/index.ts'
import { exigirOrigen, formulario, type Opciones, pedir, pedirBytes, type Respuesta } from '../../nucleo/http/index.ts'
import { CABECERAS_PARCIAL, camposDePagina, camposDeTabla, tablaDeParcial } from '../../nucleo/http/formularios.ts'
import { RespuestaCortada } from '../../nucleo/http/transporte.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../nucleo/parse/texto.ts'
import { mensajeDe } from '../../nucleo/registro.ts'

export const DESCRIPTORES_DIARIO: ReadonlyArray<DescriptorFuente> = [
  {
    clave: 'diario',
    dominio: 'diario',
    nombre: 'Diario Oficial',
    portal: 'https://svrpubindc.imprenta.gov.co/diario/index.xhtml',
    cobertura: 'Ediciones del Diario Oficial por número, rango de fechas o tipo y número de norma.',
    limitaciones: 'Lista ediciones, no trae articulado ni un PDF con enlace estable; un vacío no prueba que la norma no exista.',
    capacidades: ['buscar'],
  },
]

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

export type Diario = { readonly numero: string; readonly tipoEdicion: string; readonly fecha: string }
type Filtros = { readonly numero?: string; readonly desde?: string; readonly hasta?: string; readonly tipo?: keyof typeof TIPOS; readonly numeroNorma?: string; readonly limite: number }
export type Resultado = { readonly items: ReadonlyArray<Diario>; readonly total: number }
type Campos = Record<string, string>

/** Pide y, si el portal cortó la respuesta a la mitad, lo intenta una vez más. */
async function pedirConReintento(url: string, opciones?: Opciones): Promise<Respuesta> {
  try {
    return await pedir(url, opciones).catch((e: unknown) => {
      if (!(e instanceof RespuestaCortada)) throw e
      return pedir(url, opciones)
    })
  } catch (e) {
    throw new Error(`No se pudo contactar la consulta del Diario Oficial (Imprenta Nacional): ${mensajeDe(e)}. No significa que no haya diarios; reintenta en unos minutos.`)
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

const camposDeFiltro = ({ numero, desde, hasta, tipo, numeroNorma }: Filtros): Campos => ({
  ...(numero && { numeroDiarioOf: numero }),
  ...(desde && { fechaInicial_input: desde }),
  ...(hasta && { fechaFinal_input: hasta }),
  ...(tipo && { tipoNorma_input: TIPOS[tipo] }),
  ...(numeroNorma && { numeroNorma }),
})

type Enviar = (accept: string, cabeceras: Campos, cuerpo: Campos) => Promise<Respuesta>

/** La sesión de la consulta con los filtros puestos, lista para enviar su formulario. */
async function abrirConsulta(f: Filtros): Promise<{ readonly filtros: Campos; readonly enviar: Enviar; readonly cookies: string }> {
  const inicio = await pedirConReintento(BASE, { abreSesion: true })
  if (inicio.status !== 200) throw new Error(`La consulta del Diario Oficial respondió ${inicio.status} al pedir ${BASE}.`)
  const { url, campos } = formularioDe(inicio.cuerpo)
  const filtros = { ...campos, ...camposDeFiltro(f) }
  const enviar: Enviar = (accept, cabeceras, cuerpo) =>
    pedirConReintento(url, { accept, ...formulario(cuerpo, inicio.cookies, cabeceras) })

  return { filtros, enviar, cookies: inicio.cookies }
}

/** Los diarios publicados que cumplen los filtros, del más reciente al más antiguo. */
export async function buscar(f: Filtros): Promise<Resultado> {
  const { filtros, enviar } = await abrirConsulta(f)
  const r = await enviar('text/html,*/*', {}, { ...filtros, btnBuscar: '' })
  if (r.status !== 200) throw new Error(`La búsqueda en el Diario Oficial respondió ${r.status}.`)
  const { items, total, viewState } = resultadoDe(r.cuerpo)
  const salida = [...items]
  for (let primera = POR_PAGINA; salida.length < Math.min(f.limite, total) && primera < total; primera += POR_PAGINA) {
    const p = await enviar('text/xml,*/*', CABECERAS_PARCIAL, { ...filtros, ...camposDeTabla({ tabla: TABLA, evento: 'page', vista: viewState }), ...camposDePagina(TABLA, primera, POR_PAGINA), [TABLA]: TABLA })
    if (p.status !== 200) throw new Error(`El paginador del Diario Oficial respondió ${p.status}.`)
    const mas = filasDe(cargar(tablaDeParcial(p.cuerpo, TABLA, 'el Diario Oficial')))
    if (!mas.length) break
    salida.push(...mas)
  }
  return { items: salida.slice(0, f.limite), total }
}

// El visor de «Ver Diario» incrusta el PDF con una dirección que solo vale en la sesión que la pidió (medido el 2026-12-29).
const PDF_INCRUSTADO = /<object type="application\/pdf" data="([^"]+)"/

/** La edición con ese número y su PDF; `undefined` si la consulta no la lista. */
export async function descargarEdicion(numero: string): Promise<{ readonly diario: Diario; readonly datos: Buffer } | undefined> {
  const { filtros, enviar, cookies } = await abrirConsulta({ numero, limite: 1 })
  const r = await enviar('text/html,*/*', {}, { ...filtros, btnBuscar: '' })
  if (r.status !== 200) throw new Error(`La búsqueda en el Diario Oficial respondió ${r.status}.`)
  const { items, viewState } = resultadoDe(r.cuerpo)
  const diario = items[0]
  if (!diario) return undefined
  const boton = cargar(r.cuerpo).find('button[title="Ver Diario"]').first().attr('name')
  if (!boton) throw new CanarioError('la consulta del Diario Oficial ya no trae el botón «Ver Diario»')
  const visor = await enviar('text/html,*/*', {}, { ...filtros, 'javax.faces.ViewState': viewState, [boton]: '' })
  // Ediciones antiguas: el portal lista el diario y avisa que no hay PDF (medido el 2026-12-29 en el 40000).
  if (/no tiene PDF asociado/i.test(visor.cuerpo)) throw new Error(`El Diario Oficial ${diario.numero} está listado, pero el portal dice que no tiene PDF asociado. Eso no prueba que la edición no exista.`)
  const ruta = PDF_INCRUSTADO.exec(visor.cuerpo)?.[1]?.replaceAll('&amp;', '&')
  if (!ruta) throw new CanarioError('el visor del Diario Oficial ya no incrusta el PDF de la edición')
  const url = exigirOrigen({ nombre: 'el Diario Oficial', dominios: [BASE] }, new URL(ruta, BASE).toString())
  const { status, datos } = await pedirBytes(url, { cabeceras: { Cookie: cookies } })
  if (status !== 200 || datos.subarray(0, 5).toString('latin1') !== '%PDF-') throw new CanarioError(`la descarga de la edición ${diario.numero} no devolvió un PDF (HTTP ${status})`)
  return { diario, datos }
}
