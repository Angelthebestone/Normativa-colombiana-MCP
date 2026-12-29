import { z } from 'zod'
import { pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonDe } from '../../../nucleo/parse/json.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { hoy, indiceDeFichero, soloDigitos } from './fichero.ts'

export const URL_NCM = 'https://portalunico.siscomex.gov.br/classif/api/publico/nomenclatura/download/json?perfil=PUBLICO'
const QUIEN = 'Siscomex Classif'
// Medido el 2026-12-29: 15.157 códigos; muy por debajo, el fichero llegó mal.
const MINIMO = 10_000
const TESTIGO = '09011110'

const LINEA = z.object({ c: z.string(), d: z.string() })
const INDICE = z.object({ version: z.string(), lineas: z.array(LINEA) })
export type IndiceNcm = z.output<typeof INDICE>

const RESPUESTA = z.object({ Data_Ultima_Atualizacao_NCM: z.string(), Ato: z.string(), Nomenclaturas: z.array(z.object({ Codigo: z.string(), Descricao: z.string() })) })

// La parada diaria (01:00-03:00 de Brasilia) llega como 200 y el límite de 10 descargas por hora como 422, ambos con un código: son fallos.
const FALLO = z.object({ code: z.string(), message: z.string().optional() })

const SUPERINDICES: Readonly<Record<string, string>> = { '2': '²', '3': '³' }

// La NCM marca cursivas, subíndices y superíndices con <i>, <sub> y <sup> (medido el 2026-12-29).
const sinMarcado = (texto: string): string =>
  colapsarEspacios(texto.replace(/<sup>([23])<\/sup>/g, (_, n: string) => SUPERINDICES[n]!).replace(/<\/?(?:i|sub|sup)>/g, ''))

export function leerNomenclatura(cuerpo: string): IndiceNcm {
  const crudo = jsonDe<unknown>(cuerpo, QUIEN)
  const leida = RESPUESTA.safeParse(crudo)
  if (!leida.success) {
    const fallo = FALLO.safeParse(crudo)
    if (fallo.success) {
      const motivo = fallo.data.message?.replace(/<[^>]*>/g, '') ?? 'su parada diaria es de 01:00 a 03:00 de Brasilia'
      throw new Error(`${QUIEN} no está disponible (${fallo.data.code}): ${motivo} No es un vacío; reintenta más tarde.`)
    }
    throw new CanarioError(`${QUIEN}: la respuesta ya no trae Nomenclaturas`)
  }
  const { Nomenclaturas, Data_Ultima_Atualizacao_NCM, Ato } = leida.data
  const nombres = new Map(Nomenclaturas.map((n) => [soloDigitos(n.Codigo), sinMarcado(n.Descricao)]))
  const lineas = [...nombres]
    .filter(([c]) => c.length === 8)
    .map(([c, d]) => ({ c, d: [4, 6].flatMap((n) => nombres.get(c.slice(0, n)) ?? []).concat(d).join(' › ') }))
    .sort((a, b) => (a.c < b.c ? -1 : 1))
  if (lineas.length < MINIMO / 2 || !lineas.some((l) => l.c === TESTIGO)) throw new CanarioError(`${QUIEN}: faltan líneas de 8 dígitos (hay ${lineas.length})`)
  return { version: `NCM ${Data_Ultima_Atualizacao_NCM}, ${Ato}`, lineas }
}

export const indiceNcm = (): Promise<IndiceNcm> =>
  indiceDeFichero(`br-ncm-2:${hoy()}`, INDICE, async () => {
    const r = await pedir(URL_NCM, { accept: 'application/json' })
    if (r.status !== 200 && r.status !== 422) throw new Error(`${QUIEN} respondió ${r.status}.`)
    return leerNomenclatura(r.cuerpo)
  })
