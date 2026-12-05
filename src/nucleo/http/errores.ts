/**
 * El portal pidió una pausa (Retry-After) más larga de la que una llamada puede esperar. La pausa queda
 * vigente para el host: las peticiones siguientes tampoco salen antes del plazo.
 */
export class PortalEnPausaError extends Error {
  constructor(host: string, pedidoMs: number, restanteMs: number) {
    super(
      `La fuente ${host} pidió una pausa de ${Math.ceil(pedidoMs / 1000)} s (Retry-After); quedan ` +
        `${Math.ceil(restanteMs / 1000)} s y no se envió la petición para no incumplirla.`,
    )
    this.name = 'PortalEnPausaError'
  }
}
