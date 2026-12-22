import { partirEnBloques } from '../norma/documento.ts'
import { CanarioError } from './errores.ts'
import { cargar, textoDe } from './limpieza.ts'
import { colapsarEspacios } from './texto.ts'

export type NotaDeArticulo = { readonly articulo: string; readonly nota: string }

/** La nota se interpreta al leerla: una compilación trae miles y se muestran las de unos pocos artículos. */
class NotaDeCaja implements NotaDeArticulo {
  readonly articulo: string
  readonly #etiqueta: string
  readonly #crudo: string
  constructor(articulo: string, etiqueta: string, crudo: string) {
    this.articulo = articulo
    this.#etiqueta = etiqueta
    this.#crudo = crudo
  }

  get nota(): string {
    const contenido = textoDeCaja(this.#crudo)
    return contenido && `${this.#etiqueta}: ${contenido}`
  }
}

export type DocumentoAvance = { readonly texto: string; readonly ficha: ReadonlyArray<string>; readonly notas: ReadonlyArray<NotaDeArticulo> }

const CAJA = '[class*="caja_vja"]'
const CARACTERES_POR_NOTA = 6000

export const traeCajas = (html: string): boolean => /<a\b[^>]*\bclass\s*=\s*["']?[^"'>]*caja_vja_encabezado/i.test(html)

export const cortarNota = (s: string): string =>
  s.length > CARACTERES_POR_NOTA ? `${s.slice(0, CARACTERES_POR_NOTA)}… (nota cortada; sigue en el enlace)` : s

// El fichero js/ de la página trae una función insRow<n> por caja, con su HTML en description[0].
const LINEA_DE_CAJA = /^[^\S\n]*(?:function[^\S\n]+insRow(\d+)[^\S\n]*\(|description\[0\][^\S\n]*=[^\S\n]*"(.*)";[^\S\n]*$)/gm

function cajasDelFichero(js: string): ReadonlyMap<number, string> {
  const cajas = new Map<number, string>()
  let actual: number | undefined
  for (const m of js.matchAll(LINEA_DE_CAJA)) {
    if (m[1] !== undefined) actual = Number(m[1])
    else if (actual !== undefined) cajas.set(actual, m[2]!)
  }
  return cajas
}

const textoDeCaja = (html: string): string => textoDe(cargar(html)).split('\n').map(colapsarEspacios).filter(Boolean).join('; ')

type Caja = { readonly n: number; readonly etiqueta: string }

// El árbol de la página muere al volver: segmentar y armar las notas ya no lo necesitan.
function marcar(html: string): { readonly marcado: string; readonly cajas: ReadonlyArray<Caja> } | null {
  const pagina = cargar(html)
  const panel = pagina.find('.panel-fondo-documento')
  if (!panel.length) return null
  const cajas = pagina.find('a[class*="caja_vja_encabezado"]').mapa((a) => {
    const etiqueta = colapsarEspacios(a.text())
    const n = /insRow(\d+)/.exec(a.attr('href') ?? '')?.[1]
    if (n === undefined) throw new CanarioError(`una caja de notas no dice a qué función de datos corresponde: ${etiqueta}`)
    const caja = a.parent().closest(CAJA)
    ;(caja.length ? caja : a).reemplazar(`\n⟦NOTA ${n}⟧\n`)
    return { n: Number(n), etiqueta }
  })
  pagina.find(CAJA).reemplazar()
  return { marcado: textoDe(panel), cajas }
}

/** El documento de un visor de Avance Jurídico, o null si la página no es de ese visor. */
export function leerAvanceJuridico(html: string, js: string | null): DocumentoAvance | null {
  const marcada = marcar(html)
  if (!marcada) return null
  const { marcado, cajas } = marcada
  if (cajas.length && js === null) throw new CanarioError('el documento trae cajas de notas y no se leyó su fichero de datos')
  const datos = cajasDelFichero(js ?? '')
  const dueno = new Map(partirEnBloques(marcado).bloques.flatMap((b) => [...b.texto.matchAll(/^⟦NOTA (\d+)⟧$/gm)].map((m) => [Number(m[1]), b.rotulo] as const)))
  const ficha: string[] = []
  const notas: NotaDeArticulo[] = []
  for (const { n, etiqueta } of cajas) {
    const crudo = datos.get(n)
    if (crudo === undefined) throw new CanarioError(`el fichero de datos no trae la caja ${n} («${etiqueta}») de la página`)
    const articulo = dueno.get(n)
    if (articulo !== undefined) notas.push(new NotaDeCaja(articulo, etiqueta, crudo))
    else if (textoDeCaja(crudo)) ficha.push(`${etiqueta} (copiado tal cual del normograma): ${cortarNota(textoDeCaja(crudo))}`)
  }
  return { texto: marcado.replace(/^⟦NOTA \d+⟧\n?/gm, '').replace(/\n{3,}/g, '\n\n').trim(), ficha, notas }
}
