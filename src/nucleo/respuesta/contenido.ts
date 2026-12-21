type MimeImagen = 'image/png' | 'image/jpeg'

export type BloqueImagen = {
  readonly mimeType: MimeImagen
  readonly datos: Uint8Array
  readonly pagina: number
}

export type Contenido = {
  readonly texto: string
  readonly imagenes: ReadonlyArray<BloqueImagen>
}

export const soloTexto = (texto: string): Contenido => ({ texto, imagenes: [] })

type BloqueMcp =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'image'; readonly data: string; readonly mimeType: MimeImagen }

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
