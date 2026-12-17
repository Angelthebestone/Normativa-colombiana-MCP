/** Los parágrafos de un artículo: qué pide `paragrafos` y cómo se separan del cuerpo, sin E/S. */
import { ArgumentoInvalidoError } from '../parse/errores.ts'
import { sinTildes } from '../parse/texto.ts'

export type PedidoParagrafos =
  | { readonly clase: 'todos' }
  | { readonly clase: 'sin' }
  | { readonly clase: 'solo' }
  | { readonly clase: 'algunos'; readonly claves: ReadonlyArray<string> }

type Paragrafo = { readonly clave: string; readonly texto: string }

// Formas medidas en el Gestor y la CREG el 2026-12-16: «PARÁGRAFO 1.», «PARÁGRAFO TRANSITORIO 3.», «PARÁGRAFO 1o. TRANSITORIO.», «Parágrafo.».
const ETIQUETA = String.raw`(?:N[oº°]|\d+[ \t]*[oº°]?|TRANSITORIO|[ÚU]NICO|PRIMERO|SEGUNDO|TERCERO|CUARTO|QUINTO|SEXTO|S[EÉ]PTIMO|OCTAVO|NOVENO|D[EÉ]CIMO)`
const ENCABEZADO = new RegExp(String.raw`^[ \t]*PAR[AÁ]GRAFO((?:\.?[ \t]+${ETIQUETA})*)[ \t]*[.:\-–]`, 'gim')

const ORDINALES: Readonly<Record<string, string>> = {
  primero: '1', segundo: '2', tercero: '3', cuarto: '4', quinto: '5', sexto: '6', septimo: '7', octavo: '8', noveno: '9', decimo: '10',
}

/** «1o.», «Transitorio 2», «1o. TRANSITORIO», «No. 1», «PRIMERO», «» → «1», «transitorio 2», «transitorio 1», «1», «1», «unico». */
function claveDe(etiqueta: string): string {
  const palabras = sinTildes(etiqueta).toLowerCase().replace(/par[aá]grafo/g, ' ').split(/[^a-z0-9]+/).filter(Boolean)
  const transitorio = palabras.includes('transitorio')
  const numero = palabras.map((p) => ORDINALES[p] ?? p.replace(/^(\d+)o$/, '$1')).find((p) => /^\d+$/.test(p))
  return [transitorio ? 'transitorio' : '', numero ?? ''].filter(Boolean).join(' ') || 'unico'
}

// Una nota sobre el artículo entero cierra los parágrafos: tras ella van «TEXTO ANTERIOR» y sus parágrafos viejos (arts. 64 y 176 C.P., 2026-12-16).
const COLA = /^[ \t]*\((?:Art[ií]culo[ \t]+)?(?:modificad|adicionad|derogad|subrogad|sustituid|reglamentad|declarad|corregid)/im

type Partes = { readonly cuerpo: string; readonly paragrafos: ReadonlyArray<Paragrafo>; readonly cola: string }

/** Cuerpo, parágrafos y cola del artículo; una nota «(Parágrafo adicionado…)» va con el parágrafo que la precede. O(n). */
function partirParagrafos(texto: string): Partes {
  const inicios = [...texto.matchAll(ENCABEZADO)].map((m) => ({ pos: m.index, clave: claveDe(m[1] ?? '') }))
  const primero = inicios[0]?.pos
  if (primero === undefined) return { cuerpo: texto, paragrafos: [], cola: '' }
  const enCola = COLA.exec(texto.slice(primero))
  const fin = enCola ? primero + enCola.index : texto.length
  const propios = inicios.filter((p) => p.pos < fin)
  const paragrafos = propios.map((p, i) => ({ clave: p.clave, texto: texto.slice(p.pos, propios[i + 1]?.pos ?? fin).trim() }))
  return { cuerpo: texto.slice(0, primero).trim(), paragrafos, cola: texto.slice(fin).trim() }
}

// Sin el cuerpo, de la cola solo quedan las notas: el texto anterior del artículo entero no es un parágrafo.
const notasDe = (cola: string): string => cola.split('\n').filter((l) => /^\s*\(/.test(l)).join('\n')

/** Lee `paragrafos` en la frontera. @example pedidoDeParagrafos('1, transitorio 2') // algunos: ['1', 'transitorio 2'] */
export function pedidoDeParagrafos(valor: string | undefined): PedidoParagrafos {
  if (valor === undefined) return { clase: 'todos' }
  const limpio = sinTildes(valor).trim().toLowerCase()
  if (limpio === 'sin') return { clase: 'sin' }
  if (limpio === 'solo') return { clase: 'solo' }
  const claves = limpio.split(/\s*[,;]\s*|\s+y\s+/).filter(Boolean).map(claveDe)
  if (!claves.length) {
    throw new ArgumentoInvalidoError('«paragrafos» va como "sin", "solo" o los parágrafos que quieres, por ejemplo "2" o "1, transitorio 2".')
  }
  return { clase: 'algunos', claves }
}

const casa = (clave: string, pedida: string): boolean => clave === pedida || (pedida === 'transitorio' && clave.startsWith('transitorio'))

/** El texto del artículo según `paragrafos` y, si algo se quitó o no existe, el aviso que lo dice. */
export function conParagrafos(texto: string, rotulo: string, pedido: PedidoParagrafos): { readonly texto: string; readonly aviso: string } {
  if (pedido.clase === 'todos') return { texto, aviso: '' }
  const { cuerpo, paragrafos, cola } = partirParagrafos(texto)
  const lista = paragrafos.map((p) => p.clave).join(', ')
  if (pedido.clase === 'sin') {
    return { texto: [cuerpo, cola].filter(Boolean).join('\n'), aviso: paragrafos.length ? `${rotulo}: se omitieron sus parágrafos (${lista}).` : '' }
  }
  if (!paragrafos.length) return { texto: '', aviso: `El ${rotulo} no tiene parágrafos.` }
  const elegidos = pedido.clase === 'solo' ? paragrafos : paragrafos.filter((p) => pedido.claves.some((c) => casa(p.clave, c)))
  const faltan = pedido.clase === 'algunos' ? pedido.claves.filter((c) => !paragrafos.some((p) => casa(p.clave, c))) : []
  const avisoFaltan = faltan.length ? `No tiene el parágrafo ${faltan.join(', ')}; sus parágrafos son: ${lista}.` : ''
  if (!elegidos.length) return { texto: '', aviso: `El ${rotulo}: ${avisoFaltan}` }
  return { texto: [...elegidos.map((p) => p.texto), notasDe(cola)].filter(Boolean).join('\n'), aviso: `${rotulo}, solo parágrafos (sin el cuerpo del artículo). ${avisoFaltan}`.trim() }
}
