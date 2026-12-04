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
  url: string
  token: string
}

const textoDe = (p: Providencia): string =>
  p.titulaciones.map((t) => `${t.problema} ${t.respuesta} ${t.nota}`).join(' ')

export function contienenTodas(items: Providencia[], frase: string): { items: Providencia[]; exigidos: string[]; omitidos: number } {
  const exigidos = terminosSignificativos(frase)
  if (exigidos.length < 2) return { items, exigidos, omitidos: 0 }
  const quedan = items.filter((p) => {
    const heno = sinTildes(textoDe(p)).toLowerCase()
    return exigidos.every((t) => heno.includes(t))
  })
  return { items: quedan, exigidos, omitidos: items.length - quedan.length }
}
