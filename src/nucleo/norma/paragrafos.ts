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

// Un selector son palabras sueltas, sin expresión que retroceda: «No.» repetido aún bloqueaba el proceso con la de antes (Capy en el PR #34, 2026-12-21).
const PALABRAS_DE_SELECTOR: ReadonlySet<string> = new Set(['paragrafo', 'transitorio', 'unico', 'primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto', 'septimo', 'octavo', 'noveno', 'decimo', 'no', 'n°', 'nº'])
// Ningún selector real pasa de unos 30 caracteres («paragrafo transitorio 12»); el tope acota el trabajo antes de mirar nada.
const LARGO_MAXIMO = 120

/** «2», «1o», «1 °», «No. 1», «paragrafo primero», «transitorio 2»: cada palabra es un número, un ordinal tras un número o una palabra conocida. O(n). */
function esSelector(pieza: string): boolean {
  const palabras = pieza.split(/[\s.]+/).filter(Boolean)
  return palabras.length > 0 && palabras.every((w, i) => /^\d+[oº°]?$/.test(w) || PALABRAS_DE_SELECTOR.has(w) || (/^[oº°]$/.test(w) && /\d$/.test(palabras[i - 1] ?? '')))
}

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

// Tras el último parágrafo, una nota sobre el artículo entero abre la cola (notas y TEXTO ANTERIOR del art. 176 C.P., 2026-12-16).
const COLA = /^[ \t]*(?:\((?:Art[ií]culo[ \t]+)?(?:modificad|adicionad|derogad|subrogad|sustituid|reglamentad|declarad|corregid)|TEXTO ANTERIOR:)/im
// La versión anterior del artículo entero, como la deja la pestaña «Norma Anterior» del Gestor (art. 64 C.P.).
const ARTICULO_ANTERIOR = /^[ \t]*TEXTO ANTERIOR:[ \t]*ART[IÍ]CULO/im
const LINEA_ANTERIOR = /^[ \t]*TEXTO ANTERIOR:/gim

type Inicio = { readonly pos: number; readonly clave: string }
type Partes = { readonly cuerpo: string; readonly paragrafos: ReadonlyArray<Paragrafo>; readonly cola: string }

/** Dónde empieza el texto viejo: el artículo anterior entero o el «TEXTO ANTERIOR» que precede a un parágrafo de clave repetida. */
function inicioDelTextoViejo(texto: string, inicios: ReadonlyArray<Inicio>): number {
  const articulo = ARTICULO_ANTERIOR.exec(texto)?.index ?? texto.length
  const vistas = new Set<string>()
  const repetido = inicios.find((p) => vistas.has(p.clave) || !vistas.add(p.clave))
  if (!repetido) return articulo
  const antes = [...texto.slice(0, repetido.pos).matchAll(LINEA_ANTERIOR)].at(-1)?.index ?? repetido.pos
  return Math.min(articulo, antes)
}

/** Cuerpo, parágrafos vigentes y cola del artículo; una nota entre parágrafos va con el que la precede. O(n). */
function partirParagrafos(texto: string): Partes {
  const inicios = [...texto.matchAll(ENCABEZADO)].map((m) => ({ pos: m.index, clave: claveDe(m[1] ?? '') }))
  const viejo = inicioDelTextoViejo(texto, inicios)
  const propios = inicios.filter((p) => p.pos < viejo)
  const [primero, ultimo] = [propios[0], propios.at(-1)]
  if (!primero || !ultimo) return { cuerpo: texto, paragrafos: [], cola: '' }
  const trasEncabezado = texto.indexOf('\n', ultimo.pos) + 1 || viejo
  const enCola = trasEncabezado < viejo ? COLA.exec(texto.slice(trasEncabezado, viejo)) : null
  const fin = enCola ? trasEncabezado + enCola.index : viejo
  const paragrafos = propios.map((p, i) => ({ clave: p.clave, texto: texto.slice(p.pos, propios[i + 1]?.pos ?? fin).trim() }))
  return { cuerpo: texto.slice(0, primero.pos).trim(), paragrafos, cola: texto.slice(fin).trim() }
}

// Sin el cuerpo, de la cola solo quedan las notas: el texto anterior del artículo entero no es un parágrafo.
const notasDe = (cola: string): string => cola.split('\n').filter((l) => /^\s*\(/.test(l)).join('\n')

/** Lee `paragrafos` en la frontera. @example pedidoDeParagrafos('1, transitorio 2') // algunos: ['1', 'transitorio 2'] */
export function pedidoDeParagrafos(valor: string | undefined): PedidoParagrafos {
  if (valor === undefined) return { clase: 'todos' }
  const limpio = sinTildes(valor).trim().toLowerCase()
  if (limpio === 'sin') return { clase: 'sin' }
  if (limpio === 'solo') return { clase: 'solo' }
  if (limpio.length > LARGO_MAXIMO) throw new ArgumentoInvalidoError(`«paragrafos» admite hasta ${LARGO_MAXIMO} caracteres; pide los parágrafos separados por comas, por ejemplo "2, 3".`)
  const piezas = limpio.split(/\s*[,;]\s*|\s+y\s+/).filter(Boolean)
  // «2-3» daba solo el 2 y «xyz» el parágrafo único (Capy en el PR #32, 2026-12-17): cada pieza se valida entera.
  const malas = piezas.filter((p) => !esSelector(p))
  if (!piezas.length || malas.length) {
    const cuales = malas.length ? `No entiendo ${malas.map((m) => `«${m}»`).join(', ')}. ` : ''
    throw new ArgumentoInvalidoError(
      `${cuales}«paragrafos» va como "sin", "solo" o los parágrafos que quieres separados por comas, por ejemplo "2", "2, 3" o "1, transitorio 2".`,
    )
  }
  return { clase: 'algunos', claves: piezas.map(claveDe) }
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
