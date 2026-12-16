import {
  cabecerasCondicionales,
  politicaDeCopia,
  TTL_BUSQUEDA_MS,
  identidadDeNorma,
  ttlDeNorma,
  type Copia,
} from '../cache/index.ts'
import type { Copias } from '../cache/copias.ts'
import { diagnosticarRespuesta } from '../respuesta/portal_roto.ts'
import { decodificar } from './decodificar.ts'
import { errorDegradado, type Disyuntor } from './disyuntor.ts'
import { PortalEnPausaError, PortalRotoError } from './errores.ts'
import type { Metricas } from './metricas.ts'
import { pideCalma, type Reintento } from './reintento.ts'
import type { OpcionesPedir, Respuesta } from './tipos.ts'
import { crudo, RespuestaNoCompletada, TOPE_TEXTO, TopeExcedido, type Cruda } from './transporte.ts'

type DepsPedir = { copias: Copias; disyuntor: Disyuntor; metricas: Metricas; reintento: Reintento }

function ttlDe(url: string, texto: string, fecha: number, explicito?: number): number {
  if (explicito !== undefined) return explicito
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
    extra: Record<string, string> = {},
    cuerpo?: string,
    opciones: OpcionesPedir = {},
  ): Promise<Respuesta> {
    const host = new URL(url).host
    const esGet = cuerpo === undefined
    anotarUrl(url)

    const clave = esGet ? url : `${url} ${cuerpo}`
    const copia = obtenerCopia(clave)
    const desdeCopia = (c: Copia): Respuesta => {
      anotarCopia()
      return { status: c.status, cuerpo: c.cuerpo, cookies: '', cabeceras: c.cabeceras }
    }

    if (copia && Date.now() < copia.vence) return desdeCopia(copia)

    const degradarO = (): Respuesta | null =>
      copia && opciones.degradarDesdeCopia ? desdeCopia(copia) : null

    const est = estadoDe(host)
    if (est.degradado) {
      const d = degradarO()
      if (d) return d
      throw errorDegradado(host, est)
    }

    const condicionales = copia && esGet ? cabecerasCondicionales(copia) : {}
    let r: Cruda
    try {
      r = await conReintento(
        url,
        () => crudo(url, timeout, accept, { ...extra, ...condicionales }, TOPE_TEXTO, cuerpo)
      )
    } catch (e) {
      const causa = e instanceof Error ? e.message : String(e)
      if (e instanceof RespuestaNoCompletada) {
        // El host fue alcanzado y la petición salió, pero la respuesta no se completó (timeout de lectura o
        // corte a mitad): no es «no se pudo contactar». Se cuenta como respuesta mala, que solo abre una pausa
        // corta en memoria si se repite, nunca la de 300 s persistida de «sin_conexion».
        anotarFallo(host, { tipo: 'respuesta_mala', causa })
      } else if (!(e instanceof TopeExcedido) && !(e instanceof PortalEnPausaError)) {
        // El tope (respondió y mandó demasiado) y la pausa pedida por el portal no son fallos de conexión; los de
        // establecimiento antes de respuesta (ConexionNoAceptada, ECONNREFUSED, ...) sí abren la pausa de 300 s.
        anotarFallo(host, { tipo: 'sin_conexion', causa })
      }
      const d = degradarO()
      if (d) return d
      throw e
    }

    // 304: la copia sigue vigente; se actualiza la fecha para quien vuelva a leerla.
    if (r.status === 304 && copia) {
      restablecer(host)
      anotarRed(0)
      const fecha = Date.now()
      refrescarCopia(clave, fecha, fecha + ttlDe(url, copia.cuerpo, fecha, opciones.ttlMs))
      return desdeCopia(copia)
    }

    if (pideCalma(r.status)) {
      const e = errorDeCalma(host, r.status, r.retryAfter)
      const d = degradarO()
      if (d) return d
      throw e
    }

    const texto = decodificar(r.datos, r.contentType)
    // Bucle 301 (SUIN) o página de mantenimiento cuenta como 5xx.
    const diag = diagnosticarRespuesta(url, r.status, r.cabeceras, texto)
    if (r.status >= 500 || diag.roto) {
      anotarFallo(host, {
        tipo: 'respuesta_mala',
        causa: r.status >= 500 ? `HTTP ${r.status}` : (diag.motivo ?? 'respuesta rota del portal'),
      })
      // Una página de mantenimiento con 200 tampoco es el documento: ni se devuelve ni se cachea.
      const d = degradarO()
      if (d) return d
      if (r.status >= 500) throw new Error(`El portal respondió ${r.status}.`)
      throw new PortalRotoError(host, diag.motivo ?? 'respuesta rota del portal')
    }
    restablecer(host)

    anotarRed(r.datos.length)

    const politica = politicaDeCopia(url, esGet ? 'GET' : 'POST', r.contentType)
    if (politica !== 'ninguna' && r.status === 200) {
      const fecha = Date.now()
      const ttl = politica === 'busqueda' ? TTL_BUSQUEDA_MS : ttlDe(url, texto, fecha, opciones.ttlMs)
      guardarCopia(clave, { cuerpo: texto, status: r.status, cabeceras: r.cabeceras, fecha, vence: fecha + ttl })
    }
    return { status: r.status, cuerpo: texto, cookies: r.cookies, cabeceras: r.cabeceras }
  }

  // Fusión de GET idénticos en vuelo (POST no se fusionan).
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
    // Corte Suprema responde 200 con página de mantenimiento: se valida el JSON.
    try {
      return JSON.parse(r.cuerpo) as T
    } catch {
      throw new Error(`${new URL(url).host} respondió algo que no es JSON (estado ${r.status}).`)
    }
  }

  return { pedir, pedirJson }
}
