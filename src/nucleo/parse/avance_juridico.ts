// Medido el 2026-12-03 (CREG 70/1998, 30/2018, 174/2021 y DIAN 165/2023): fuera de .panel-fondo-documento quedan menú y visor.
// Medido el 2026-12-06 (DIAN 1165/2019, Supersalud 1035/2022): las cajas «Concordancias», «Doctrina Concordante», «Notas de
// Vigencia», «Notas del Editor», «Legislación Anterior» y «Jurisprudencia» llegan como <table> vacía y las llena un fichero
// `js/<documento>.js` con una función insRowN() por caja; sin leerlo, el texto sale sin las notas de vigencia.
import { segmentar } from '../norma/documento.ts'
import { CanarioError } from './errores.ts'
import { cargar, textoDe } from './limpieza.ts'
import { colapsarEspacios } from './texto.ts'

type NotaDeCaja = { readonly articulo: string; readonly nota: string }

export type DocumentoAvance = {
  readonly texto: string
  readonly ficha: ReadonlyArray<string>
  readonly notas: ReadonlyArray<NotaDeCaja>
}

const ENCABEZADO = 'a[class*="caja_vja_encabezado"]'
const CAJA = '[class*="caja_vja"]'
const FILA = /^\s*description\[0\]\s*=\s*"(.*)";\s*$/
const FUNCION = /^\s*function\s+insRow(\d+)\s*\(/
const MARCA = /^⟦NOTA (\d+)⟧$/gm
// Una nota más larga se corta diciéndolo: el texto íntegro está en el enlace.
const CARACTERES_POR_NOTA = 6000

// Lo mismo que el selector ENCABEZADO sin cargar el DOM: en el DUR 1625 de la DIAN (6,5 MB) cheerio tardaba ~400 ms y esto <1 ms (medido el 2026-12-16).
const ENCABEZADO_EN_CRUDO = /<a\b[^>]*\bclass\s*=\s*["']?[^"'>]*caja_vja_encabezado/i

/** Si la página trae cajas de notas, su contenido está en el fichero de datos del documento. O(n) sin construir el DOM. */
export const traeCajas = (html: string): boolean => ENCABEZADO_EN_CRUDO.test(html)

// Las cajas de un documento por número de insRowN: el HTML de cada una, tal como lo inserta la página.
function cajasDelFichero(js: string): ReadonlyMap<number, string> {
  const cajas = new Map<number, string>()
  let actual: number | undefined
  for (const linea of js.split(/\r?\n/)) {
    const f = FUNCION.exec(linea)
    if (f) actual = Number(f[1])
    const d = actual === undefined ? null : FILA.exec(linea)
    if (d && actual !== undefined) cajas.set(actual, d[1] ?? '')
  }
  return cajas
}

/** Una nota más larga que el tope se corta diciéndolo; se corta al mostrarla, después de resumirla. */
export const cortarNota = (s: string): string =>
  s.length > CARACTERES_POR_NOTA ? `${s.slice(0, CARACTERES_POR_NOTA)}… (nota cortada; sigue en el enlace)` : s

// Cada <p> de la caja es una anotación (una norma, un concepto): se separan para que no se lean como una sola.
const textoDeCaja = (html: string): string =>
  textoDe(cargar(`<div id="caja">${html}</div>`), '#caja')
    .split(/\n/)
    .map(colapsarEspacios)
    .filter(Boolean)
    .join('; ')

type Caja = { readonly n: number; readonly etiqueta: string }

function leerCajas(js: string | null, encontradas: ReadonlyArray<Caja>): ReadonlyMap<number, string> {
  if (!encontradas.length) return new Map()
  if (js === null) throw new CanarioError('el documento trae cajas de notas y no se leyó su fichero de datos')
  const datos = cajasDelFichero(js)
  const textos = new Map<number, string>()
  for (const { n, etiqueta } of encontradas) {
    const html = datos.get(n)
    if (html === undefined) throw new CanarioError(`el fichero de datos no trae la caja ${n} («${etiqueta}») de la página`)
    textos.set(n, textoDeCaja(html))
  }
  return textos
}

/**
 * El texto del documento y, aparte, lo que dicen sus cajas: las de antes del primer artículo van a la ficha y las demás
 * quedan como nota del artículo al que siguen. Devuelve null si la página no es de este visor.
 */
export function leerAvanceJuridico(html: string, js: string | null): DocumentoAvance | null {
  const $ = cargar(html)
  if (!$('.panel-fondo-documento').length) return null
  const encontradas: Caja[] = []
  $(ENCABEZADO).each((_, a) => {
    const n = /insRow(\d+)/.exec($(a).attr('href') ?? '')?.[1]
    if (n === undefined) throw new CanarioError(`una caja de notas no dice a qué función de datos corresponde: ${$(a).text().trim()}`)
    encontradas.push({ n: Number(n), etiqueta: colapsarEspacios($(a).text()) })
    // La marca sustituye a la caja entera si el encabezado va dentro de una, para que `$(CAJA).remove()` no la borre, y lleva un salto
    // antes: sin él, un encabezado en línea con texto previo dejaría la marca pegada a ese texto y no se reconocería.
    const $caja = $(a).parents(CAJA).first()
    const destino = $caja.length ? $caja : $(a)
    destino.replaceWith(`<p>\n⟦NOTA ${n}⟧</p>`)
  })
  $(`table${CAJA}`).remove()
  $(CAJA).remove()
  const textos = leerCajas(js, encontradas)
  const marcado = textoDe($, '.panel-fondo-documento')
  const seg = segmentar(marcado)
  const dueno = new Map<number, string>()
  for (const b of seg.bloques) for (const m of b.texto.matchAll(MARCA)) dueno.set(Number(m[1]), b.rotulo)
  const ficha: string[] = []
  const notas: NotaDeCaja[] = []
  for (const { n, etiqueta } of encontradas) {
    const contenido = textos.get(n) ?? ''
    if (!contenido) continue
    const articulo = dueno.get(n)
    if (articulo === undefined) ficha.push(`${etiqueta} (copiado tal cual del normograma): ${cortarNota(contenido)}`)
    else notas.push({ articulo, nota: `${etiqueta}: ${contenido}` })
  }
  const texto = marcado.replace(/^⟦NOTA \d+⟧\n?/gm, '').replace(/\n{3,}/g, '\n\n').trim()
  return { texto, ficha, notas }
}
