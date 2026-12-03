import { sinTildes } from '../../../nucleo/parse/texto.ts'
import { terminosSignificativos } from '../../gestor/index.ts'

export type Titulacion = { problema: string; respuesta: string; nota: string }
export type Providencia = {
  radicado: string
  fecha: string
  ponente: string
  sala: string
  clase: string
  actor: string
  demandado: string
  titulaciones: Titulacion[]
  /** Ficha del proceso en SAMAI: es el enlace citable, no el del buscador. */
  url: string
  /** Token firmado para VER la providencia: única vía a su texto, porque la ficha pide anti-robot. Caduca en una hora. */
  token: string
}

const textoDe = (p: Providencia): string =>
  p.titulaciones.map((t) => `${t.problema} ${t.respuesta} ${t.nota}`).join(' ')

/**
 * Filtro local AND: SAMAI une los términos con OR, así que exigir TODOS va aquí, sobre el texto que el buscador
 * sí publica. Las vacías no se exigen: «nulidad electoral» no debe descartar por no traer «de».
 */
export function contienenTodas(items: Providencia[], frase: string): { items: Providencia[]; exigidos: string[]; omitidos: number } {
  const exigidos = terminosSignificativos(frase)
  if (exigidos.length < 2) return { items, exigidos, omitidos: 0 }
  const quedan = items.filter((p) => {
    const heno = sinTildes(textoDe(p)).toLowerCase()
    return exigidos.every((t) => heno.includes(t))
  })
  return { items: quedan, exigidos, omitidos: items.length - quedan.length }
}
