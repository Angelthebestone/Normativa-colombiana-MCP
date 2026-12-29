import type { Nodo } from '../html/index.ts'
import { exigirOrigen, type Origen, pedir, type Respuesta } from './index.ts'
import { CanarioError } from '../parse/errores.ts'
import { cargar } from '../parse/limpieza.ts'

const SALTOS = 4
const PLAZO_MS = 25_000

/** Una página de un sitio ASP.NET WebForms tal como quedó tras el último envío. */
export type Pantalla = { readonly url: string; readonly html: string }

// Un desplegable sin elegir va en «-1» si el formulario lo ofrece; si no, ASP.NET rechaza un valor que no está en la lista.
function valorDeSelect(select: Nodo): string {
  const opciones = select.find('option')
  if (opciones.filter((o) => o.attr('value') === '-1').length) return '-1'
  const elegida = opciones.filter((o) => o.attr('selected') !== undefined)
  return (elegida.length ? elegida : opciones).attr('value') ?? '-1'
}

function formularioDe(html: string): URLSearchParams {
  const formulario = new URLSearchParams()
  cargar(html)
    .find('input[name], select[name]')
    .cada((c) => {
      const tipo = c.attr('type') ?? ''
      if (/submit|button|checkbox/i.test(tipo) || (/radio/i.test(tipo) && c.attr('checked') === undefined)) return
      formulario.set(c.attr('name')!, c.nombre === 'select' ? valorDeSelect(c) : (c.attr('value') ?? ''))
    })
  return formulario
}

/** Una visita con cookies a formularios WebForms que solo responden dentro de su sesión. Ejemplo: `await sesionWebForms(sipi, portada).abrir()`. */
export function sesionWebForms(origen: Origen, portada: string) {
  const galletas = new Map<string, string>()

  async function pedirEnSesion(url: string, cabeceras: Record<string, string> = {}, cuerpo?: string): Promise<Respuesta> {
    const Cookie = [...galletas].map(([k, v]) => `${k}=${v}`).join('; ')
    const r = await pedir(url, { plazo: PLAZO_MS, cabeceras: { ...(Cookie ? { Cookie } : {}), ...cabeceras }, cuerpo, abreSesion: true })
    for (const par of r.cookies.split('; ')) if (par.indexOf('=') > 0) galletas.set(par.slice(0, par.indexOf('=')), par.slice(par.indexOf('=') + 1))
    return r
  }

  async function seguir(url: string, primera: Promise<Respuesta>): Promise<Pantalla> {
    let [actual, r] = [url, await primera]
    for (let i = 0; i < SALTOS && r.status >= 300 && r.status < 400; i++) {
      actual = exigirOrigen(origen, new URL(r.cabeceras['location'] ?? portada, actual).toString())
      r = await pedirEnSesion(actual)
    }
    if (r.status !== 200) throw new Error(`${origen.nombre} respondió ${r.status} al navegar sus formularios.`)
    return { url: actual, html: r.cuerpo }
  }

  /** Envía el formulario de la pantalla como si se pulsara `destino`; `campos` pisa lo que ya traía. */
  async function enviar({ url, html }: Pantalla, destino: string, campos: Record<string, string> = {}): Promise<Pantalla> {
    const accion = exigirOrigen(origen, new URL(cargar(html).find('form').attr('action') || url, url).toString())
    const formulario = formularioDe(html)
    for (const [k, v] of Object.entries({ __EVENTTARGET: destino, __EVENTARGUMENT: '', ...campos })) formulario.set(k, v)
    return seguir(accion, pedirEnSesion(accion, { 'Content-Type': 'application/x-www-form-urlencoded', Referer: url }, formulario.toString()))
  }

  return { abrir: () => seguir(portada, pedirEnSesion(portada)), enviar }
}

/** Las cabeceras de un envío parcial de PrimeFaces. */
export const CABECERAS_PARCIAL = { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'Faces-Request': 'partial/ajax', 'X-Requested-With': 'XMLHttpRequest' } as const

type Evento = { readonly tabla: string; readonly evento: 'filter' | 'page'; readonly vista: string }

/** Los campos con que una tabla de PrimeFaces filtra o pasa página. */
export const camposDeTabla = ({ tabla, evento, vista }: Evento): Record<string, string> => ({
  'javax.faces.ViewState': vista,
  'javax.faces.partial.ajax': 'true',
  'javax.faces.source': tabla,
  'javax.faces.partial.execute': tabla,
  'javax.faces.partial.render': tabla,
  'javax.faces.behavior.event': evento,
  'javax.faces.partial.event': evento,
  [`${tabla}_encodeFeature`]: 'true',
})

/** Los campos que piden `filas` filas desde `primera`. */
export const camposDePagina = (tabla: string, primera: number, filas: number): Record<string, string> => ({
  [`${tabla}_pagination`]: 'true',
  [`${tabla}_first`]: String(primera),
  [`${tabla}_rows`]: String(filas),
  [`${tabla}_skipChildren`]: 'true',
})

/** El HTML de la tabla que trae una respuesta parcial. */
export function tablaDeParcial(xml: string, tabla: string, quien: string): string {
  const html = new RegExp(`<update id="${tabla}"><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></update>`).exec(xml)?.[1]
  if (html === undefined) throw new CanarioError(`${quien} ya no devuelve el fragmento de la tabla ${tabla} al filtrar o pasar página`)
  return html
}
