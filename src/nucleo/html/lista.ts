import { Elemento } from './arbol.ts'

const SIN_NUMERO = /list-style(?:-type)?\s*:[^;]*\b(?:none|disc|circle|square)\b/i
const TIPO_CSS = /list-style(?:-type)?\s*:[^;]*\b(lower-alpha|lower-latin|upper-alpha|upper-latin|lower-roman|upper-roman)\b/i
const TIPOS: Readonly<Record<string, string>> = { 'lower-alpha': 'a', 'lower-latin': 'a', 'upper-alpha': 'A', 'upper-latin': 'A', 'lower-roman': 'i', 'upper-roman': 'I' }
const YA_NUMERADO =
  /^\s*["“«]?\(?(?:§|art[ií]culo\s+\d|par[aá]grafo\b|\d{1,3}(?:\.\d{1,2})+\.?(?=\s)|\d{1,3}\s*[a-zº°]?\s*(?:\.(?!\d)|\)|-\s)|\d{1,3}[º°](?=\s)|[a-zñ]\s?[.)](?=\s)|[ivxl]{1,6}[.)](?=\s)|(?:primer[oa]?|segund[oa]|tercer[oa]?|cuart[oa]|quint[oa]|sext[oa]|s[eé]ptim[oa]|octav[oa]|noven[oa]|d[eé]cim[oa])\s*[.:-])/i
const ROMANOS = [[100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']] as const

function letras(n: number): string {
  return n > 26 ? `${letras(Math.floor((n - 1) / 26))}${letras(((n - 1) % 26) + 1)}` : String.fromCharCode(96 + n)
}

function romano(n: number): string {
  let resto = n
  return ROMANOS.map(([valor, signo]) => {
    const veces = Math.floor(resto / valor)
    resto -= veces * valor
    return signo.repeat(veces)
  }).join('')
}

function marcaDe(n: number, tipo: string): string {
  if (n < 1 || !'aAiI'.includes(tipo)) return `${n}.`
  const signo = tipo.toLowerCase() === 'a' ? letras(n) : romano(n)
  return `${tipo === tipo.toLowerCase() ? signo : signo.toUpperCase()}.`
}

const tipoDe = (e: Elemento): string | undefined => e.atributo('type') ?? TIPOS[TIPO_CSS.exec(e.atributo('style') ?? '')?.[1]?.toLowerCase() ?? '']

const sinNumero = (e: Elemento): boolean => SIN_NUMERO.test(e.atributo('style') ?? '')

/** El ordinal que el navegador pinta delante de cada `li` de un `ol`; nada en una lista sin números. O(n). */
export function marcasDe(ol: Elemento): ReadonlyMap<Elemento, string> | undefined {
  if (sinNumero(ol) || ol.atributo('reversed') !== undefined || ol.atributo('class')?.includes('breadcrumb')) return undefined
  const marcas = new Map<Elemento, string>()
  let n = Number.parseInt(ol.atributo('start') ?? '', 10)
  if (Number.isNaN(n)) n = 1
  for (const li of ol.hijos) {
    if (!(li instanceof Elemento) || li.nombre !== 'li') continue
    const propio = Number.parseInt(li.atributo('value') ?? '', 10)
    if (!Number.isNaN(propio)) n = propio
    if (!sinNumero(li)) marcas.set(li, marcaDe(n, tipoDe(li) ?? tipoDe(ol) ?? '1'))
    n++
  }
  return marcas
}

/** El texto de un `li` con su ordinal, si el texto no trae ya el suyo. */
export const conMarca = (marca: string, texto: string): string => (!texto.trim() || YA_NUMERADO.test(texto) ? texto : `${marca} ${texto.trimStart()}`)
