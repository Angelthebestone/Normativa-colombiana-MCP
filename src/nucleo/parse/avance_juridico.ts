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
const CARACTERES_POR_NOTA = 6000

const ENCABEZADO_EN_CRUDO = /<a\b[^>]*\bclass\s*=\s*["']?[^"'>]*caja_vja_encabezado/i

export const traeCajas = (html: string): boolean => ENCABEZADO_EN_CRUDO.test(html)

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

export const cortarNota = (s: string): string =>
  s.length > CARACTERES_POR_NOTA ? `${s.slice(0, CARACTERES_POR_NOTA)}… (nota cortada; sigue en el enlace)` : s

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

export function leerAvanceJuridico(html: string, js: string | null): DocumentoAvance | null {
  const $ = cargar(html)
  if (!$('.panel-fondo-documento').length) return null
  const encontradas: Caja[] = []
  $(ENCABEZADO).each((_, a) => {
    const n = /insRow(\d+)/.exec($(a).attr('href') ?? '')?.[1]
    if (n === undefined) throw new CanarioError(`una caja de notas no dice a qué función de datos corresponde: ${$(a).text().trim()}`)
    encontradas.push({ n: Number(n), etiqueta: colapsarEspacios($(a).text()) })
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
