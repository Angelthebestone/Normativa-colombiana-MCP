/**
 * Lo que devuelve una herramienta al cliente MCP: texto y, cuando la fuente es un
 * PDF escaneado, las páginas como imágenes para que las lea el modelo. Este
 * servidor no hace OCR: solo entrega lo que el documento trae, sin transcribirlo.
 */

export type MimeImagen = 'image/png' | 'image/jpeg'

export type BloqueImagen = {
  readonly mimeType: MimeImagen
  readonly datos: Uint8Array
  /** Lo que dice el texto de la respuesta de esta imagen, para que se pueda casar. */
  readonly pagina: number
}

export type Contenido = {
  readonly texto: string
  readonly imagenes: ReadonlyArray<BloqueImagen>
}

export const soloTexto = (texto: string): Contenido => ({ texto, imagenes: [] })

export type BloqueMcp =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'image'; readonly data: string; readonly mimeType: MimeImagen }

/** Los bloques del protocolo: el texto primero y luego una imagen por página. */
export function bloquesMcp(contenido: Contenido): ReadonlyArray<BloqueMcp> {
  return [
    { type: 'text', text: contenido.texto },
    ...contenido.imagenes.map((i) => ({
      type: 'image' as const,
      data: Buffer.from(i.datos).toString('base64'),
      mimeType: i.mimeType,
    })),
  ]
}
