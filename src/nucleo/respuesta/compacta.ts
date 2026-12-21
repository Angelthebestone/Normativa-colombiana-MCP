import { lineaVer, type Remision } from './compacta_ver.ts'

export type Notas = 'resumen' | 'completas' | 'ninguna'
export const NOTAS: ReadonlyArray<Notas> = ['resumen', 'completas', 'ninguna']

export const llevaLineaDeModo = (clase: string, cabecera: boolean): boolean => clase !== 'lectura' || cabecera

export const notasDe = (valor: string | undefined): Notas => NOTAS.find((n) => n === valor) ?? 'resumen'

const NOTA_VER = / ?\(Ver\s+([^()]+)\)/gi
const INICIO_DE_INCISO = /^(?:\d+(?:\.\d+)*\s*[.)°º-]|[a-zñ]\)|[a-zñ]\.\s|[IVXLCDM]+[.)]\s|PAR[AÁ]GRAFO|ART[IÍ]CULO|CAP[IÍ]TULO|T[IÍ]TULO|[-•–*]\s|\()/i
const FIN_DE_FRASE = /[.:;!?]$/

function unirLineasDuras(parrafo: string): string {
  const lineas = parrafo.split('\n').map((l) => l.trim()).filter((l) => l && !/^[.,;]+$/.test(l))
  return lineas.reduce((acc, linea, i) => {
    if (i === 0) return linea
    const parte = FIN_DE_FRASE.test(acc) || INICIO_DE_INCISO.test(linea)
    return `${acc}${parte ? '\n' : ' '}${linea}`
  }, '')
}

const unirParrafos = (texto: string): string =>
  texto
    .split(/\n[ \t]*\n/)
    .map(unirLineasDuras)
    .filter(Boolean)
    .join('\n')

const sinPunto = (s: string): string => s.trim().replace(/[.,;]+$/, '').trim()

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

const articulo = (texto: string): string =>
  sinPunto(texto.replace(/^Arts?\.?\s*/i, '')).replace(/\bNum\.\s*/gi, 'num. ')

const tipoDe = (tipo: string): string =>
  tipo.replace(/(^|\s)(\p{Ll})/gu, (_m, espacio: string, letra: string) => `${espacio}${letra.toUpperCase()}`)

function normaDe(nombre: string, articulos: ReadonlyArray<string>): Remision {
  const m = /^(.+?)\s+(\d+[A-Za-z]?)\s+de\s+(\d{4})$/.exec(sinPunto(nombre))
  if (m) return { clase: 'norma', tipo: tipoDe(m[1]!), numero: m[2]!, anio: m[3]!, articulos }
  return { clase: 'nombre', nombre: sinPunto(nombre), articulos }
}

function remisionDe(contenido: string): Remision {
  const limpio = sinPunto(contenido.replace(/\s+/g, ' ')).replace(/^el\s+/i, '')
  const sentencias = sentenciasDe(limpio)
  if (sentencias) return sentencias
  const delante = /^(Arts?\.\s*.+),\s*([^\d,][^,]*\d{4})$/i.exec(limpio)
  if (delante) return normaDe(delante[2]!, articulo(delante[1]!).split(/\s*,\s*|\s+y\s+/))
  const [nombre = '', ...arts] = limpio.split(/\s*;\s*/)
  if (arts.some((a) => !/^Arts?\.?/i.test(a))) return { clase: 'literal', texto: limpio }
  const r = normaDe(nombre, arts.map(articulo))
  return r.clase === 'nombre' && !arts.length && !/^[A-ZÁÉÍÓÚ]/.test(nombre) ? { clase: 'literal', texto: limpio } : r
}

function extraerNotas(texto: string): { readonly texto: string; readonly remisiones: ReadonlyArray<Remision> } {
  const remisiones: Remision[] = []
  const limpio = texto.replace(NOTA_VER, (_m, contenido: string) => {
    remisiones.push(remisionDe(contenido))
    return ''
  })
  return { texto: limpio, remisiones }
}

export function compactar(texto: string, notas: Notas): { readonly texto: string; readonly ver: string } {
  if (notas === 'completas') return { texto: unirParrafos(texto), ver: '' }
  const { texto: limpio, remisiones } = extraerNotas(texto)
  return { texto: unirParrafos(limpio), ver: notas === 'resumen' ? lineaVer(remisiones) : '' }
}
