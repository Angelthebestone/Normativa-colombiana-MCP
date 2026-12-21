type MimeImagen = 'image/png' | 'image/jpeg'

export type BloqueImagen = {
  readonly mimeType: MimeImagen
  readonly datos: Uint8Array
}

export type Contenido = {
  readonly texto: string
  readonly imagenes: ReadonlyArray<BloqueImagen>
}

export const soloTexto = (texto: string): Contenido => ({ texto, imagenes: [] })

