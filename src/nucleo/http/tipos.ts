export type Respuesta = {
  status: number
  cuerpo: string
  cookies: string
  cabeceras: Record<string, string>
}

export type OpcionesPedir = {
  ttlMs?: number
  degradarDesdeCopia?: boolean
}
