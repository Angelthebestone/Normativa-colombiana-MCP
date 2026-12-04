/**
 * Un PDF que no se pudo interpretar. Siempre dice qué se esperaba y qué se halló
 * —o qué hace falta para leerlo—: devolver texto vacío se leería como «la norma
 * no dice nada», que es el peor fallo posible en este servidor.
 */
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

/** Una imagen que este lector no sabe pasar a píxeles (JBIG2 o JPX). */
export class ImagenNoSoportadaError extends Error {
  constructor(filtro: string) {
    super(`La página escaneada usa ${filtro}, que este lector no decodifica.`)
    this.name = 'ImagenNoSoportadaError'
  }
}
