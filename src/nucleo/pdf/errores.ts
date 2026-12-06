/** Un PDF ilegible: el error dice qué se esperaba; nunca se devuelve texto vacío. */
export class PdfIlegibleError extends Error {
  constructor(motivo: string) {
    super(`No se pudo leer el PDF: ${motivo}`)
    this.name = 'PdfIlegibleError'
  }
}

/** El PDF pide una contraseña que no se tiene (distinto de estar roto). */
export class PdfProtegidoError extends Error {
  constructor() {
    super(
      'Este PDF está cifrado y no abre con contraseña de usuario vacía: hace falta la contraseña del documento. ' +
        'No es que no tenga texto: es que no se puede descifrar sin ella.',
    )
    this.name = 'PdfProtegidoError'
  }
}

export class ImagenNoSoportadaError extends Error {
  constructor(filtro: string) {
    super(`La página escaneada usa ${filtro}, que este lector no decodifica.`)
    this.name = 'ImagenNoSoportadaError'
  }
}
