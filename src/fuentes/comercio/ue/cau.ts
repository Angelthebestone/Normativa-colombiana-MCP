import { exigirOrigen, pedir, pedirOk } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { textoDeFragmento } from '../../../nucleo/parse/texto.ts'

// Compilación del Código Aduanero de la Unión (R. 952/2013) medida el 2026-12-29; EUR-Lex responde 202 con un reto antibot y no se usa.
export const COMPILACION = '2022-12-12'
export const URL_CAU = 'https://publications.europa.eu/resource/celex/02013R0952-20221212'

const titulo = (n: number): RegExp => new RegExp(`>\\s*Art[ií]culo(?:\\s|&nbsp;|\\u00a0)+${n}\\s*<`)

const CELLAR = { nombre: 'Cellar (Oficina de Publicaciones de la UE)', dominios: ['https://publications.europa.eu'] }
const CABECERAS = { accept: 'application/xhtml+xml', cabeceras: { 'Accept-Language': 'spa' }, plazo: 90_000 }

// Cellar redirige a una dirección http: se pide la misma por https, sin bajar de protocolo.
async function compilado(): Promise<string> {
  const r = await pedir(URL_CAU, CABECERAS)
  const { location } = r.cabeceras
  if (r.status === 200) return r.cuerpo
  if (!location) throw new Error(`${CELLAR.nombre} respondió ${r.status} sin decir a dónde ir.`)
  const destino = exigirOrigen(CELLAR, location.replace(/^http:/, 'https:'))
  return (await pedirOk(CELLAR.nombre, destino, CABECERAS)).cuerpo
}

/** El texto del artículo 42 (sanciones) en español, de la compilación consultada. */
export async function articulo42(): Promise<string> {
  const cuerpo = await compilado()
  const desde = cuerpo.search(titulo(42))
  const rotulo = cuerpo.search(titulo(43))
  if (desde < 0 || rotulo <= desde) throw new CanarioError('Cellar: la compilación del Código Aduanero ya no trae los artículos 42 y 43')
  // El rótulo del 43 casa en el «>» de su etiqueta: se corta donde esta abre.
  const hasta = cuerpo.lastIndexOf('<', rotulo)
  return textoDeFragmento(cuerpo.slice(desde + 1, hasta).replace(/^[^<]*</, '<')).replace(/\s*(?:▼[BCM]\d*|Sección 6 Recursos)\s*/g, ' ').trim()
}
