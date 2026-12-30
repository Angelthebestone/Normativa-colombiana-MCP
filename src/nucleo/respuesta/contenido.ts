import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'

type MimeImagen = 'image/png' | 'image/jpeg'

type BloqueImagen = {
  readonly mimeType: MimeImagen
  readonly datos: Uint8Array
}

export type Contenido = {
  readonly texto: string
  readonly imagenes: ReadonlyArray<BloqueImagen>
}

export const soloTexto = (texto: string): Contenido => ({ texto, imagenes: [] })

export const ANOTACIONES: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
}

export function vacio(que: string, sugerencia: string, lineaAlcance?: string): string {
  return `${lineaAlcance ? `${lineaAlcance}\n\n` : ''}No encontré ${que} en las fuentes consultadas.\n\n${sugerencia}`
}
