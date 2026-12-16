import { errorDegradado, type Disyuntor } from './disyuntor.ts'
import { PortalEnPausaError } from './errores.ts'
import type { Metricas } from './metricas.ts'
import { pideCalma, type Reintento } from './reintento.ts'
import { crudo, RespuestaNoCompletada, TOPE_BINARIO, TopeExcedido, type Cruda } from './transporte.ts'

export function crearPedirBytes({
  disyuntor,
  metricas,
  reintento,
}: {
  disyuntor: Disyuntor
  metricas: Metricas
  reintento: Reintento
}) {
  const { anotarFallo, estadoDe, restablecer } = disyuntor
  const { anotarRed } = metricas
  const { conReintento, errorDeCalma } = reintento

  // Para los PDF: `decodificar` los destruye y `fetch` suelto salta ritmo y CA.
  async function pedirBytes(
    url: string,
    timeout = 90_000,
    accept = 'application/pdf,*/*',
  ): Promise<{ status: number; datos: Buffer; contentType: string }> {
    const host = new URL(url).host
    const est = estadoDe(host)
    if (est.degradado) throw errorDegradado(host, est)
    let r: Cruda
    try {
      r = await conReintento(url, () => crudo(url, timeout, accept, {}, TOPE_BINARIO))
    } catch (e) {
      const causa = e instanceof Error ? e.message : String(e)
      if (e instanceof RespuestaNoCompletada) {
        // Timeout de lectura o corte a mitad con el host ya alcanzado: se cuenta como respuesta mala (pausa corta
        // en memoria si se repite), nunca como la pausa persistida de 300 s de «sin_conexion».
        anotarFallo(host, { tipo: 'respuesta_mala', causa })
      } else if (!(e instanceof TopeExcedido) && !(e instanceof PortalEnPausaError)) {
        // El tope (respondió y mandó demasiado) y la pausa pedida por el portal no son fallos de conexión; los de
        // establecimiento antes de respuesta (ConexionNoAceptada, ECONNREFUSED, ...) sí abren la pausa de 300 s.
        anotarFallo(host, { tipo: 'sin_conexion', causa })
      }
      throw e
    }
    if (pideCalma(r.status)) throw errorDeCalma(host, r.status, r.retryAfter)
    if (r.status >= 500) anotarFallo(host, { tipo: 'respuesta_mala', causa: `HTTP ${r.status}` })
    else restablecer(host)
    anotarRed(r.datos.length)
    return { status: r.status, datos: r.datos, contentType: r.contentType }
  }

  return pedirBytes
}
