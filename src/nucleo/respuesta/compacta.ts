/**
 * Formato compacto de lectura: párrafos de un salto, líneas duras unidas y notas `(Ver …)` agrupadas en una
 * línea `Ver:`. Fuera de los saltos solo toca las notas `(Ver …)`.
 *
 * En el Gestor todas son anotaciones del editor, no del cuerpo: o bien están en el popover oculto de jurisprudencia
 * y vigencia (`div#juris…`/`.jurisprudencia`), o bien son un párrafo `<p>(Ver …)</p>` independiente entre los del
 * artículo (a veces con rótulo «Nota:»). Ninguna interrumpe el enunciado: 5607 notas en 7 páginas cacheadas (5452 de
 * la Constitución, id 4125) y en la lectura en vivo de esa página el 2026-12-16 (200, mismas cifras); cero casos
 * propios del cuerpo. El parser aplana el popover y esos párrafos no tienen marca propia (son `<p>` hermanos de los
 * normativos), así que la única señal tras parsear es el texto `(Ver …)`; la extracción es textual y trataría igual
 * una referencia propia si alguna norma no revisada la trajera.
 *
 * Las marcas que alteran el texto («Modificado», «Derogado», «Adicionado») no son notas `Ver` y no se tocan.
 *
 * @example
 * compactar('Texto\nseguido.\n\n(Ver Ley 1436 de 2011)\n\n(Ver Ley 1438 de 2011)', 'resumen')
 * // → { texto: 'Texto seguido.', ver: 'Ver: Leyes 1436 y 1438 de 2011.' }
 */

import { lineaVer, type Remision } from './compacta_ver.ts'

export type Notas = 'resumen' | 'completas' | 'ninguna'
export const NOTAS: ReadonlyArray<Notas> = ['resumen', 'completas', 'ninguna']

// La lectura compacta empieza por el texto: la línea de modo solo va con cabecera o en listas y comparaciones,
// que es donde una lista de candidatas podría leerse como la norma.
export const llevaLineaDeModo = (clase: string, cabecera: boolean): boolean => clase !== 'lectura' || cabecera

// El enum publicado en los esquemas es de texto; aquí se estrecha a la unión, con `resumen` por defecto.
export const notasDe = (valor: string | undefined): Notas => NOTAS.find((n) => n === valor) ?? 'resumen'

// El Gestor escribe «(Ver …)» y a veces «(ver …)» (art. 29 de la Constitución, medido el 2026-12-15). El espacio
// de delante se va con la nota para no dejar dos seguidos en el renglón.
const NOTA_VER = / ?\(Ver\s+([^()]+)\)/gi
// Delante de esto un salto es estructura (numeral, literal, inciso, parágrafo), no una línea partida.
const INICIO_DE_INCISO = /^(?:\d+(?:\.\d+)*\s*[.)°º-]|[a-zñ]\)|[a-zñ]\.\s|[IVXLCDM]+[.)]\s|PAR[AÁ]GRAFO|ART[IÍ]CULO|CAP[IÍ]TULO|T[IÍ]TULO|[-•–*]\s|\()/i
const FIN_DE_FRASE = /[.:;!?]$/

/** Une los saltos simples de un párrafo salvo delante de un numeral o tras un punto, dos puntos o punto y coma. */
export function unirLineasDuras(parrafo: string): string {
  const lineas = parrafo.split('\n').map((l) => l.trim()).filter(Boolean)
  return lineas.reduce((acc, linea, i) => {
    if (i === 0) return linea
    const parte = FIN_DE_FRASE.test(acc) || INICIO_DE_INCISO.test(linea)
    return `${acc}${parte ? '\n' : ' '}${linea}`
  }, '')
}

/** Párrafos separados por un solo salto: las líneas en blanco del portal no aportan texto. */
export const unirParrafos = (texto: string): string =>
  texto
    .split(/\n[ \t]*\n/)
    .map(unirLineasDuras)
    .filter(Boolean)
    .join('\n')

const sinPunto = (s: string): string => s.trim().replace(/[.,;]+$/, '').trim()

// «C-048-2001», «C-432-04», «C-673 de 2015» → «C-048/01», «C-432/04», «C-673/15».
function sentencia(texto: string): string | undefined {
  const m = /^(SU|[A-Z])\s*-\s*(\d+[A-Z]?)\s*(?:[-/]|\s+de\s+)\s*(\d{2}|\d{4})$/i.exec(sinPunto(texto))
  if (!m) return undefined
  return `${m[1]!.toUpperCase()}-${m[2]}/${m[3]!.slice(-2)}`
}

function sentenciasDe(contenido: string): Remision | undefined {
  const m = /^Sentencias?(?:\s+de\s+la\s+Corte\s+Constitucional)?\s*:?\s*(.+)$/i.exec(contenido)
  if (!m) return undefined
  const partes = m[1]!.split(/\s*[;,]\s*|\s+y\s+/).map(sentencia)
  if (!partes.length || partes.some((p) => p === undefined)) return undefined
  return { clase: 'sentencias', sentencias: partes.filter((p): p is string => p !== undefined) }
}

// «Art. 6o.», «Art. 38 Num. 7», «art. 2.2.1.3.1» → «6o», «38 num. 7», «2.2.1.3.1».
const articulo = (texto: string): string =>
  sinPunto(texto.replace(/^Arts?\.?\s*/i, '')).replace(/\bNum\.\s*/gi, 'num. ')

function normaDe(nombre: string, articulos: ReadonlyArray<string>): Remision {
  const m = /^(.+?)\s+(\d+[A-Za-z]?)\s+de\s+(\d{4})$/.exec(sinPunto(nombre))
  if (m) return { clase: 'norma', tipo: m[1]!, numero: m[2]!, anio: m[3]!, articulos }
  return { clase: 'nombre', nombre: sinPunto(nombre), articulos }
}

/** Una nota `(Ver …)` a su forma; lo que no se reconoce se conserva literal, nunca se descarta. */
export function remisionDe(contenido: string): Remision {
  const limpio = sinPunto(contenido.replace(/\s+/g, ' ')).replace(/^el\s+/i, '')
  const sentencias = sentenciasDe(limpio)
  if (sentencias) return sentencias
  // «art. 2.2.1.3.1, Decreto 1083 de 2015»: el artículo va delante de la norma.
  const delante = /^(Arts?\.\s*[^,]+),\s*(.+\d{4})$/i.exec(limpio)
  if (delante) return normaDe(delante[2]!, [articulo(delante[1]!)])
  const [nombre = '', ...arts] = limpio.split(/\s*;\s*/)
  if (arts.some((a) => !/^Arts?\.?/i.test(a))) return { clase: 'literal', texto: limpio }
  const r = normaDe(nombre, arts.map(articulo))
  return r.clase === 'nombre' && !arts.length && !/^[A-ZÁÉÍÓÚ]/.test(nombre) ? { clase: 'literal', texto: limpio } : r
}

/** Separa las notas `(Ver …)` del texto. O(n) sobre el texto. */
export function extraerNotas(texto: string): { readonly texto: string; readonly remisiones: ReadonlyArray<Remision> } {
  const remisiones: Remision[] = []
  const limpio = texto.replace(NOTA_VER, (_m, contenido: string) => {
    remisiones.push(remisionDe(contenido))
    return ''
  })
  return { texto: limpio, remisiones }
}

/**
 * Un bloque leído en formato compacto. Con `resumen` las notas van a la línea `Ver:`; con `completas` quedan
 * donde las puso la fuente; con `ninguna` se quitan. `texto` es lo que cuenta para `limite_caracteres`.
 */
export function compactar(texto: string, notas: Notas): { readonly texto: string; readonly ver: string } {
  if (notas === 'completas') return { texto: unirParrafos(texto), ver: '' }
  const { texto: limpio, remisiones } = extraerNotas(texto)
  return { texto: unirParrafos(limpio), ver: notas === 'resumen' ? lineaVer(remisiones) : '' }
}
