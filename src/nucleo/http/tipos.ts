export type Respuesta = {
  status: number
  cuerpo: string
  cookies: string
  cabeceras: Record<string, string>
  deCache?: boolean
  revalidada?: boolean
  degradada?: boolean
  fechaCopia?: number
  avisoCopia?: string
  cambio?: boolean
}

export type OpcionesPedir = {
  ttlMs?: number
  degradarDesdeCopia?: boolean
}
