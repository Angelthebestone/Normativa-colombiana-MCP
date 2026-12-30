import { pedirOk } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { recortado, textoDeFragmento } from '../../../nucleo/parse/texto.ts'
import { lineasDeNorma } from '../texto.ts'
import type { Linea } from '../tipos.ts'
import { destinoDeGovinfo } from './cargos.ts'

const ENLACE = 'https://www.govinfo.gov/link/uscode/19/1592?link-type=html'

const campo = (html: string, nombre: string): string | undefined => {
  const hallado = new RegExp(`<!--\\s*field-start:${nombre}\\s*-->([\\s\\S]*?)<!--\\s*field-end:${nombre}\\s*-->`).exec(html)?.[1]
  return hallado === undefined ? undefined : textoDeFragmento(hallado)
}

/** El texto del 19 U.S.C. § 1592 y sus notas de enmienda pendiente, con la edición que sirve govinfo. */
export async function ley1592(): Promise<{ readonly lineas: ReadonlyArray<Linea>; readonly notas: ReadonlyArray<string> }> {
  const url = await destinoDeGovinfo(ENLACE)
  const { cuerpo } = await pedirOk('govinfo', url)
  const texto = campo(cuerpo, 'statute')
  const edicion = /USCODE-(\d{4})/.exec(url)?.[1]
  if (!texto || !edicion) throw new CanarioError('govinfo: el 19 U.S.C. 1592 ya no trae su texto o su edición')
  const futura = campo(cuerpo, 'futureamendment-note')
  const credito = campo(cuerpo, 'sourcecredit')
  const version = `United States Code, edición ${edicion}, en inglés; no refleja enmiendas posteriores`
  return {
    lineas: lineasDeNorma({ titulo: '19 U.S.C. § 1592 (fraude, culpa grave y negligencia)', texto, version, enlace: url }),
    notas: [...(futura ? [`Nota de enmienda futura de la fuente: ${recortado(futura, 600)}`] : []), ...(credito ? [`Historial de la fuente: ${recortado(credito, 400)}`] : [])],
  }
}
