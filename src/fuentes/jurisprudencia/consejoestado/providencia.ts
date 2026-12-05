import { jsonDe } from '../../../nucleo/parse/json.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { sinTildes } from '../../../nucleo/parse/texto.ts'
import { terminosSignificativos } from '../../../nucleo/parse/stopwords.ts'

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
  id: IdProvidencia | null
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

export type IdProvidencia = string & { readonly __marca: 'IdProvidencia' }

// Medido el 2026-12-03: el token es «cabecera,carga,firma» en base64url; la carga lleva NumProceso, guid y exp (una hora).
const RE_ID = /^(\d{23}):([0-9A-F]{64})$/

function campoTexto(carga: unknown, campo: string): string | null {
  if (typeof carga !== 'object' || carga === null || !(campo in carga)) return null
  const valor: unknown = Reflect.get(carga, campo)
  return typeof valor === 'string' ? valor : null
}

export function idDeToken(token: string): IdProvidencia {
  const carga = jsonDe<unknown>(Buffer.from(token.split(',')[1] ?? '', 'base64url').toString('utf8'), 'la carga del token de SAMAI')
  const id = `${campoTexto(carga, 'NumProceso')}:${campoTexto(carga, 'guid')}`
  if (!RE_ID.test(id)) throw new CanarioError(`el token de SAMAI ya no trae NumProceso (23 dígitos) y guid (64 hex): ${id}`)
  return id as IdProvidencia
}

export function idDeTexto(texto: string): IdProvidencia {
  const id = texto.trim()
  if (!RE_ID.test(id)) {
    throw new ArgumentoInvalidoError(
      `id "${texto}" no tiene la forma <23 dígitos del radicado>:<64 hexadecimales>. Cópialo tal como lo da jurisprudencia con corte="consejo_estado".`,
    )
  }
  return id as IdProvidencia
}
