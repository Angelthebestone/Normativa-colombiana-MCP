export type Respuesta = {
  status: number
  cuerpo: string
  cookies: string
  /** En minúscula; la UPME publica el total en `x-wp-total`. */
  cabeceras: Record<string, string>
  deCache?: boolean
  revalidada?: boolean
  /** La fuente no respondió y se sirvió una copia: el llamador DEBE rotularlo. */
  degradada?: boolean
  /** Epoch ms de la consulta que produjo el texto servido. */
  fechaCopia?: number
  avisoCopia?: string
  cambio?: boolean
}

export type OpcionesPedir = {
  ttlMs?: number
  /** Apagado a propósito: una copia sin rotular es peor que un vacío. */
  degradarDesdeCopia?: boolean
}
