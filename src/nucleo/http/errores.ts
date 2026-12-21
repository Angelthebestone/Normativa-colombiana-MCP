export class PortalRotoError extends Error {
  constructor(host: string, motivo: string) {
    super(
      `El portal ${host} no está sirviendo el documento (${motivo}); la respuesta no se guardó como documento. ` +
        'Vuelve a intentarlo más tarde.',
    )
    this.name = 'PortalRotoError'
  }
}

export class PortalEnPausaError extends Error {
  constructor(host: string, pedido: string, restanteMs: number) {
    super(
      `La fuente ${host} pidió ${pedido}; quedan ${Math.ceil(restanteMs / 1000)} s y no se envió la petición ` +
        'para no incumplirla.',
    )
    this.name = 'PortalEnPausaError'
  }
}
