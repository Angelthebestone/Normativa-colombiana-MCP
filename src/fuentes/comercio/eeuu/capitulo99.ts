/** Qué filas del capítulo 99 se enseñan para un código: se enrutan por capítulo y no se decide si aplican. */
export type Fila99 = { readonly n: string; readonly d: string; readonly g: string }

type Familia = { readonly prefijos: RegExp; readonly capitulos: ReadonlyArray<string> }
type Exencion = { readonly n: string; readonly capitulos: ReadonlyArray<string> | null }

// Medidas sectoriales (sección 232 y salvaguardias globales) y los capítulos cuyos productos, partes o derivados nombran (HTS 2026, revisión 24).
const SECTORIALES: ReadonlyArray<Familia> = [
  { prefijos: /^9903\.82/, capitulos: ['72', '73', '74', '76', '82', '83', '84', '85', '86', '87', '89', '94'] },
  { prefijos: /^9903\.(?:74|94)/, capitulos: ['40', '70', '84', '85', '87'] },
  { prefijos: /^9903\.76/, capitulos: ['44', '94'] },
  { prefijos: /^9903\.79/, capitulos: ['84', '85'] },
  { prefijos: /^9903\.04\.[67]/, capitulos: ['29', '30'] },
  { prefijos: /^9903\.45\.3[01]/, capitulos: ['68'] },
  { prefijos: /^9903\.45\.(?:4\d|50)/, capitulos: ['28', '38', '85'] },
]

const CAPITULOS_SECTORIALES: ReadonlyArray<string> = [...new Set(SECTORIALES.flatMap((s) => s.capitulos))]
const CAPITULOS_AERONAVES: ReadonlyArray<string> = ['39', '40', '70', '73', '76', '84', '85', '88', '90', '94']
const CAPITULOS_INFORMATIVOS: ReadonlyArray<string> = ['37', '49', '85', '97']

// Exenciones del recargo por país (9903.05.32); `null` es cualquier capítulo.
const EXENCIONES: ReadonlyArray<Exencion> = [
  { n: '9903.05.86', capitulos: null },
  { n: '9903.05.87', capitulos: null },
  { n: '9903.05.88', capitulos: CAPITULOS_AERONAVES },
  { n: '9903.05.89', capitulos: ['28', '29', '30'] },
  { n: '9903.05.90', capitulos: CAPITULOS_SECTORIALES },
  { n: '9903.05.91', capitulos: null },
  { n: '9903.05.92', capitulos: CAPITULOS_INFORMATIVOS },
]

// Exenciones del recargo global 9903.03.01 (se excluyen .07 Canadá, .08 México y .09 CAFTA-DR).
const EXENCIONES_GLOBALES: ReadonlyArray<Exencion> = [
  { n: '9903.03.02', capitulos: null },
  { n: '9903.03.03', capitulos: null },
  { n: '9903.03.04', capitulos: null },
  { n: '9903.03.05', capitulos: CAPITULOS_AERONAVES },
  { n: '9903.03.06', capitulos: CAPITULOS_SECTORIALES },
  { n: '9903.03.10', capitulos: null },
  { n: '9903.03.11', capitulos: CAPITULOS_INFORMATIVOS },
]

// Una fila limitada a otros orígenes (o a los países de la Columna 2 en general note 3(b)) no toca a Colombia.
const DE_OTRO_PAIS = /United Kingdom|Japan|European Union|South Korea|Taiwan|Russian Federation|Argentina|Switzerland|Liechtenstein|general note 3\(b\)/i
const RECARGO_GLOBAL = '9903.03.01'
const TODAS_EXENCIONES = new Set([...EXENCIONES, ...EXENCIONES_GLOBALES].map((e) => e.n))

const esDeColombia = (f: Fila99): boolean => /\bColombia\b/.test(f.d)
const esSectorial = (f: Fila99): boolean => SECTORIALES.some((s) => s.prefijos.test(f.n))
const esNotaRusia = (f: Fila99): boolean => f.n.startsWith('9903.90.') && /Russian Federation/.test(f.d)
const sumaDerecho = (g: string): boolean => /[%$]/.test(g)
const aplicanA = (lista: ReadonlyArray<Exencion>, capitulo: string): Set<string> =>
  new Set(lista.filter((e) => e.capitulos?.includes(capitulo) ?? true).map((e) => e.n))

/** Las filas del capítulo 99 que se guardan en el índice. */
export const interesa = (f: Fila99): boolean =>
  esDeColombia(f) || f.n === RECARGO_GLOBAL || esSectorial(f) || TODAS_EXENCIONES.has(f.n) || esNotaRusia(f)

type Capitulo99 = {
  readonly colombia: ReadonlyArray<Fila99>
  readonly exenciones: ReadonlyArray<Fila99>
  readonly global: ReadonlyArray<Fila99>
  readonly exencionesGlobales: ReadonlyArray<Fila99>
  readonly medidas: ReadonlyArray<Fila99>
}

/** Recargo por Colombia, recargo global 9903.03.01, sus exenciones y las medidas que suman derecho en el capítulo. */
export function filasPara(filas: ReadonlyArray<Fila99>, codigo: string): Capitulo99 {
  const capitulo = codigo.slice(0, 2)
  const exentas = aplicanA(EXENCIONES, capitulo)
  const exentasGlobales = aplicanA(EXENCIONES_GLOBALES, capitulo)
  const familias = SECTORIALES.filter((s) => s.capitulos.includes(capitulo))
  return {
    colombia: filas.filter(esDeColombia),
    exenciones: filas.filter((f) => exentas.has(f.n)),
    global: filas.filter((f) => f.n === RECARGO_GLOBAL),
    exencionesGlobales: filas.filter((f) => exentasGlobales.has(f.n)),
    medidas: filas.filter((f) => sumaDerecho(f.g) && !DE_OTRO_PAIS.test(f.d) && familias.some((s) => s.prefijos.test(f.n))),
  }
}

/** Partidas 9903.90 cuyo propio texto las limita a productos de la Federación de Rusia. */
export const notasSoloRusia = (filas: ReadonlyArray<Fila99>): ReadonlySet<string> =>
  new Set(filas.filter(esNotaRusia).map((f) => f.n))
