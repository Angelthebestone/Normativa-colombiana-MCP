import {
  cabecerasCondicionales,
  politicaDeCopia,
  TTL_BUSQUEDA_MS,
  identidadDeNorma,
  ttlDeNorma,
  type Copia,
} from '../cache.ts'
import type { Copias } from '../cache/copias.ts'
import { diagnosticarRespuesta, rotuloCopia } from '../portal-roto.ts'
import { fechaBogota } from '../fecha.ts'
import { decodificar } from './decodificar.ts'
import { errorDegradado, type Disyuntor } from './disyuntor.ts'
import type { Metricas } from './metricas.ts'
import { pideCalma, type Reintento } from './reintento.ts'
import type { OpcionesPedir, Respuesta } from './tipos.ts'
import { crudo, TOPE_TEXTO, TopeExcedido, type Cruda } from './transporte.ts'

export type DepsPedir = { copias: Copias; disyuntor: Disyuntor; metricas: Metricas; reintento: Reintento }

function ttlDe(url: string, texto: string, fecha: number, explicito?: number): number {
  if (explicito !== undefined) return explicito
  const bruto = process.env['TTL_COPIA_MS']
  const forzado = bruto === undefined ? Number.NaN : Number(bruto)
  if (Number.isFinite(forzado)) return forzado
  const ident = identidadDeNorma(url, texto.slice(0, 8000))
  return ttlDeNorma(ident.tipo, ident.anio, fecha)
}

export function crearPedir({ copias, disyuntor, metricas, reintento }: DepsPedir) {
  const { guardarCopia, obtenerCopia, refrescarCopia } = copias
  const { anotarFallo, estadoDe, restablecer } = disyuntor
  const { anotarCopia, anotarRed, anotarUrl } = metricas
  const { conReintento, errorDeCalma } = reintento

  async function pedirUna(
    url: string,
    timeout = 60_000,
    accept = 'text/html,*/*',
    /** Hoy solo la `api-key` que exige el buscador de SUIN. */
    extra: Record<string, string> = {},
    cuerpo?: string,
    opciones: OpcionesPedir = {},
  ): Promise<Respuesta> {
    const host = new URL(url).host
    const esGet = cuerpo === undefined
    anotarUrl(url)

    // La copia se mira antes que el breaker: si está fresca, no hay que hablar con nadie.
    const clave = esGet ? url : `${url} ${cuerpo}`
    const copia = obtenerCopia(clave)
    const desdeCopia = (c: Copia, degradada: boolean, revalidada: boolean): Respuesta => {
      anotarCopia()
      return {
        status: c.status,
        cuerpo: c.cuerpo,
        cookies: '',
        cabeceras: c.cabeceras,
        deCache: true,
        ...(degradada ? { degradada: true } : {}),
        ...(revalidada ? { revalidada: true } : {}),
        fechaCopia: c.fecha,
        avisoCopia: degradada
          ? rotuloCopia(host, c.fecha)
          : `(servido de una copia consultada el ${fechaBogota(new Date(c.fecha))}, sin volver a la fuente)`,
      }
    }

    if (copia && Date.now() < copia.vence) return desdeCopia(copia, false, false)

    // Degradar es opt-in: quien sirve la copia es quien tiene que rotularla.
    const degradarO = (): Respuesta | null =>
      copia && opciones.degradarDesdeCopia ? desdeCopia(copia, true, false) : null

    // Las excepciones del breaker no entran al circuito de reintento por 429/503.
    const est = estadoDe(host)
    if (est.degradado) {
      const d = degradarO()
      if (d) return d
      throw errorDegradado(host, est.reintentaEnMs!, est.causa!)
    }

    const condicionales = copia && esGet ? cabecerasCondicionales(copia) : {}
    let r: Cruda
    try {
      r = await conReintento(
        url,
        () => crudo(url, timeout, accept, { ...extra, ...condicionales }, TOPE_TEXTO, cuerpo),
        Boolean(copia),
      )
    } catch (e) {
      if (!(e instanceof TopeExcedido)) anotarFallo(host, { tipo: 'sin_conexion', causa: e instanceof Error ? e.message : String(e) })
      const d = degradarO()
      if (d) return d
      throw e
    }

    // 304: la copia sigue vigente, comprobado. Se le pone la fecha de hoy, que es
    // la que lee el usuario; el cuerpo no cambia.
    if (r.status === 304 && copia) {
      restablecer(host)
      anotarRed(0)
      const fecha = Date.now()
      refrescarCopia(clave, fecha, fecha + ttlDe(url, copia.cuerpo, fecha, opciones.ttlMs))
      return desdeCopia({ ...copia, fecha }, false, true)
    }

    if (pideCalma(r.status)) {
      const e = errorDeCalma(host, r.status)
      const d = degradarO()
      if (d) return d
      throw e
    }

    const texto = decodificar(r.datos, r.contentType)
    // Un portal que se apunta a sí mismo (el 301 de SUIN) o sirve su página de
    // mantenimiento no responde aunque el código no lo diga: cuenta como un 5xx.
    const diag = diagnosticarRespuesta(url, r.status, r.cabeceras, texto)
    if (r.status >= 500 || diag.roto) {
      anotarFallo(host, { tipo: 'respuesta_mala', causa: r.status >= 500 ? `HTTP ${r.status}` : (diag.motivo ?? 'respuesta rota del portal') })
    } else {
      restablecer(host)
    }
    if (r.status >= 500) {
      const d = degradarO()
      if (d) return d
      throw new Error(`El portal respondió ${r.status}.`)
    }

    anotarRed(r.datos.length)
    const resp: Respuesta = { status: r.status, cuerpo: texto, cookies: r.cookies, cabeceras: r.cabeceras }

    // Solo documentos: congelar una búsqueda escondería lo publicado después.
    const politica = politicaDeCopia(url, esGet ? 'GET' : 'POST', r.contentType)
    if (politica !== 'ninguna' && r.status === 200) {
      const fecha = Date.now()
      if (copia && copia.cuerpo !== texto) resp.cambio = true
      const ttl = politica === 'busqueda' ? TTL_BUSQUEDA_MS : ttlDe(url, texto, fecha, opciones.ttlMs)
      guardarCopia(clave, { cuerpo: texto, status: r.status, cabeceras: r.cabeceras, fecha, vence: fecha + ttl })
    }
    return resp
  }

  // Fusión de peticiones idénticas en vuelo. Medido contra un servidor local: dos
  // GET simultáneos a la misma URL = 2 golpes; con la fusión, 1. La clave es la
  // llamada entera (timeout y opciones incluidos) y los POST no se fusionan.
  const enVuelo = new Map<string, Promise<Respuesta>>()

  function pedir(
    url: string,
    timeout = 60_000,
    accept = 'text/html,*/*',
    extra: Record<string, string> = {},
    cuerpo?: string,
    opciones: OpcionesPedir = {},
  ): Promise<Respuesta> {
    if (cuerpo !== undefined) return pedirUna(url, timeout, accept, extra, cuerpo, opciones)
    const clave = JSON.stringify([url, timeout, accept, extra, opciones])
    const enCurso = enVuelo.get(clave)
    if (enCurso) return enCurso
    const p = pedirUna(url, timeout, accept, extra, cuerpo, opciones).finally(() => enVuelo.delete(clave))
    enVuelo.set(clave, p)
    return p
  }

  async function pedirJson<T>(url: string, cuerpo: unknown, timeout = 40_000): Promise<T> {
    const r = await pedir(url, timeout, 'application/json', {}, JSON.stringify(cuerpo))
    // La Corte Suprema responde 200 con una página de mantenimiento: se valida el
    // JSON, no el código HTTP.
    try {
      return JSON.parse(r.cuerpo) as T
    } catch {
      throw new Error(`${new URL(url).host} respondió algo que no es JSON (estado ${r.status}).`)
    }
  }

  return { pedir, pedirJson }
}

export type Pedidor = ReturnType<typeof crearPedir>
