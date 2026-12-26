import { pedirOk } from '../http/index.ts'
import { listaJson } from '../parse/json.ts'
import { textoDeFragmento } from '../parse/texto.ts'

const CAMPOS = ['nombre', 'link', 'entidad', 'epigrafe', 'tipo', 'year', 'numero'] as const

/** Un documento del buscador de Avance Jurídico, con sus textos ya limpios. */
export type DocumentoAvance = Readonly<Record<(typeof CAMPOS)[number], string>>

type Buscador = { readonly buscador: string; readonly quien: string; readonly plazo?: number; readonly rechazo?: (status: number) => Error }

/** Lo que halla el buscador de normogramas de Avance Jurídico, que entrega la lista entera. @example buscarAvance({ buscador: 'prueba-dian', quien: 'la DIAN' }, 'retención') */
export async function buscarAvance({ buscador, quien, plazo, rechazo }: Buscador, consulta: string): Promise<ReadonlyArray<DocumentoAvance>> {
  const url = `https://normograma.info/${buscador}/buscador/Buscar.ashx?texto=${encodeURIComponent(consulta)}`
  const { cuerpo } = await pedirOk(`El buscador del normograma de ${quien}`, url, { plazo, rechazo, accept: 'application/json,*/*' })
  if (/^\W*no se encontraron resultados/i.test(cuerpo)) return []
  const items = listaJson<Partial<Record<keyof DocumentoAvance, string | null>>>(cuerpo, `la respuesta del buscador del normograma de ${quien}`)
  return items.map((d) => Object.fromEntries(CAMPOS.map((c) => [c, textoDeFragmento(d[c] ?? '').replace(/\ufffd$/, '…')])) as DocumentoAvance)
}
