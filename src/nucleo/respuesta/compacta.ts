export type Notas = 'resumen' | 'completas' | 'ninguna'
export const NOTAS: ReadonlyArray<Notas> = ['resumen', 'completas', 'ninguna']

export const notasDe = (valor: string | undefined): Notas => NOTAS.find((n) => n === valor) ?? 'resumen'

const NOTA_VER = / ?\(Ver\s+([^()]+)\)/gi
const INICIO_DE_INCISO = /^(?:\d+(?:\.\d+)*\s*[.)°º-]|[a-zñ]\)|[a-zñ]\.\s|[IVXLCDM]+[.)]\s|PAR[AÁ]GRAFO|ART[IÍ]CULO|CAP[IÍ]TULO|T[IÍ]TULO|[-•–*|]\s|\()/i
const FIN_DE_FRASE = /[.:;!?]$/
// El rótulo que pone el lector de cuadros va solo en su renglón.
const ROTULO_DE_CUADRO = /^\[(?:Cuadro, columna|Fuera del cuadro)[^\]]*\]$/

function unirLineasDuras(parrafo: string): string {
  const lineas = parrafo.split('\n').map((l) => l.trim()).filter((l) => l && !/^[.,;]+$/.test(l))
  return lineas.reduce((acc, linea, i) => {
    if (i === 0) return linea
    const parte = FIN_DE_FRASE.test(acc) || INICIO_DE_INCISO.test(linea) || ROTULO_DE_CUADRO.test(linea) || ROTULO_DE_CUADRO.test(lineas[i - 1]!)
    return `${acc}${parte ? '\n' : ' '}${linea}`
  }, '')
}

const unirParrafos = (texto: string): string =>
  texto
    .split(/\n[ \t]*\n/)
    .map(unirLineasDuras)
    .filter(Boolean)
    .join('\n')

/** Lo que cita una nota «(Ver …)»: las de la misma clave se escriben juntas, con sus miembros y los artículos de cada uno. */
type Remision = {
  readonly clave: string
  readonly miembros: ReadonlyArray<readonly [string, ReadonlyArray<string>]>
  readonly escribir: (miembros: ReadonlyArray<readonly [string, ReadonlySet<string>]>) => string
}

const PLURAL: Readonly<Record<string, string>> = {
  Ley: 'Leyes',
  Decreto: 'Decretos',
  'Decreto Ley': 'Decretos Ley',
  'Acto Legislativo': 'Actos Legislativos',
  Resolución: 'Resoluciones',
  Circular: 'Circulares',
  Acuerdo: 'Acuerdos',
}

const sinPunto = (s: string): string => s.trim().replace(/[.,;]+$/, '').trim()
const enumerar = (xs: ReadonlyArray<string>): string => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`)
const conArticulos = (nombre: string, xs: ReadonlySet<string>): string => (xs.size ? `${nombre} (${xs.size > 1 ? 'arts.' : 'art.'} ${enumerar([...xs])})` : nombre)

const literal = (texto: string): Remision => ({ clave: `l|${texto.toLowerCase()}`, miembros: [], escribir: () => texto })

const nombrada = (nombre: string, articulos: ReadonlyArray<string>): Remision => ({
  clave: `x|${nombre.toLowerCase()}`,
  miembros: [['', articulos]],
  escribir: ([m]) => conArticulos(nombre, m![1]),
})

function numerada([, crudo = '', numero = '', anio]: RegExpExecArray, articulos: ReadonlyArray<string>): Remision {
  const tipo = crudo.replace(/(^|\s)(\p{Ll})/gu, (_m, espacio: string, letra: string) => `${espacio}${letra.toUpperCase()}`)
  return {
    clave: `n|${tipo}|${anio}|${PLURAL[tipo] ? '' : numero}`,
    miembros: [[numero, articulos]],
    escribir: ([primera, ...otras]) =>
      otras.length ? `${PLURAL[tipo]} ${enumerar([primera!, ...otras].map((m) => conArticulos(...m)))} de ${anio}` : conArticulos(`${tipo} ${primera![0]} de ${anio}`, primera![1]),
  }
}

function normaDe(nombre: string, articulos: ReadonlyArray<string>): Remision {
  const m = /^(.+?)\s+(\d+[A-Za-z]?)\s+de\s+(\d{4})$/.exec(sinPunto(nombre))
  return m ? numerada(m, articulos) : nombrada(sinPunto(nombre), articulos)
}

function sentenciasDe(contenido: string): Remision | undefined {
  const citadas = /^Sentencias?(?:\s+de\s+la\s+Corte\s+Constitucional)?\s*:?\s*(.+)$/i.exec(contenido)?.[1]
  const partes = citadas?.split(/\s*[;,]\s*|\s+y\s+/).map((s) => /^(SU|[A-Z])\s*-\s*(\d+[A-Z]?)\s*(?:[-/]|\s+de\s+)\s*(\d{2}|\d{4})$/i.exec(sinPunto(s)))
  if (!partes?.every((m) => m !== null)) return undefined
  return {
    clave: 's',
    miembros: partes.map((m) => [`${m[1]!.toUpperCase()}-${m[2]}/${m[3]!.slice(-2)}`, []]),
    escribir: (ms) => `${ms.length > 1 ? 'Sentencias' : 'Sentencia'} ${ms.map(([s]) => s).join(', ')}`,
  }
}

const articulo = (texto: string): string => sinPunto(texto.replace(/^Arts?\.?\s*/i, '')).replace(/\bNum\.\s*/gi, 'num. ')

function remisionDe(contenido: string): Remision {
  const limpio = sinPunto(contenido.replace(/\s+/g, ' ')).replace(/^el\s+/i, '')
  const sentencias = sentenciasDe(limpio)
  if (sentencias) return sentencias
  const delante = /^(Arts?\.\s*.+),\s*([^\d,][^,]*\d{4})$/i.exec(limpio)
  if (delante) return normaDe(delante[2]!, articulo(delante[1]!).split(/\s*,\s*|\s+y\s+/))
  const [nombre = '', ...articulos] = limpio.split(/\s*;\s*/)
  if (articulos.some((a) => !/^Arts?\.?/i.test(a)) || (!articulos.length && !/^[A-ZÁÉÍÓÚ]/.test(nombre) && !/\d[A-Za-z]?\s+de\s+\d{4}$/.test(nombre))) return literal(limpio)
  return normaDe(nombre, articulos.map(articulo))
}

function lineaVer(remisiones: ReadonlyArray<Remision>): string {
  const grupos = new Map<string, { readonly miembros: Map<string, Set<string>>; readonly escribir: Remision['escribir'] }>()
  for (const { clave, miembros, escribir } of remisiones) {
    const grupo = grupos.get(clave) ?? { miembros: new Map(), escribir }
    for (const [miembro, articulos] of miembros) grupo.miembros.set(miembro, new Set([...(grupo.miembros.get(miembro) ?? []), ...articulos]))
    grupos.set(clave, grupo)
  }
  return grupos.size ? `Ver: ${[...grupos.values()].map((g) => g.escribir([...g.miembros])).join('; ')}.` : ''
}

/** El texto sin saltos de más y, según `notas`, con sus remisiones «(Ver …)» en su sitio, resumidas aparte o quitadas. */
export function compactar(texto: string, notas: Notas): { readonly texto: string; readonly ver: string } {
  if (notas === 'completas') return { texto: unirParrafos(texto), ver: '' }
  const remisiones: Remision[] = []
  const limpio = texto.replace(NOTA_VER, (_m, contenido: string) => {
    remisiones.push(remisionDe(contenido))
    return ''
  })
  return { texto: unirParrafos(limpio), ver: notas === 'resumen' ? lineaVer(remisiones) : '' }
}
