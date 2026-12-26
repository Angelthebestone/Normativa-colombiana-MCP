import type { Nodo } from '../html/index.ts'
import { cargar } from '../parse/limpieza.ts'
import { exigirOrigen, pedir, type Origen, type Respuesta } from './index.ts'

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
