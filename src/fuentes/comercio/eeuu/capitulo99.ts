/** Qué filas del capítulo 99 se enseñan para un código: se enrutan por capítulo y no se decide si aplican. */
export type Fila99 = { readonly n: string; readonly d: string; readonly g: string }

type Familia = { readonly prefijos: RegExp; readonly capitulos: ReadonlyArray<string> }

// Medidas sectoriales (sección 232) y los capítulos cuyos productos, partes o derivados nombran (HTS 2026, revisión 24).
const SECTORIALES: ReadonlyArray<Familia> = [
  { prefijos: /^9903\.82/, capitulos: ['72', '73', '74', '76', '82', '83', '84', '85', '86', '87', '89', '94'] },
  { prefijos: /^9903\.(?:74|94)/, capitulos: ['40', '70', '84', '85', '87'] },
  { prefijos: /^9903\.76/, capitulos: ['44', '94'] },
  { prefijos: /^9903\.79/, capitulos: ['84', '85'] },
  { prefijos: /^9903\.04\.[67]/, capitulos: ['29', '30'] },
]

const CAPITULOS_SECTORIALES: ReadonlyArray<string> = [...new Set(SECTORIALES.flatMap((s) => s.capitulos)), '28', '38']

// Exenciones del recargo por país; `null` es cualquier capítulo (listas de la nota 52 que no vienen en el fichero).
const EXENCIONES: ReadonlyArray<{ readonly n: string; readonly capitulos: ReadonlyArray<string> | null }> = [
  { n: '9903.05.86', capitulos: null },
  { n: '9903.05.87', capitulos: null },
  { n: '9903.05.88', capitulos: ['39', '40', '70', '73', '76', '84', '85', '88', '90', '94'] },
  { n: '9903.05.89', capitulos: ['28', '29', '30'] },
  { n: '9903.05.90', capitulos: CAPITULOS_SECTORIALES },
  { n: '9903.05.92', capitulos: ['37', '49', '85', '97'] },
]

// Una fila que nombra a otro país como origen no puede tocar un producto colombiano.
const DE_OTRO_PAIS = /United Kingdom|Japan|European Union|South Korea|Taiwan|Russian Federation|Argentina/

const esDeColombia = (f: Fila99): boolean => /\bColombia\b/.test(f.d)

const esSectorial = (f: Fila99): boolean => SECTORIALES.some((s) => s.prefijos.test(f.n))

/** Las filas del capítulo 99 que se guardan en el índice. */
export const interesa = (f: Fila99): boolean => esDeColombia(f) || esSectorial(f) || EXENCIONES.some((e) => e.n === f.n)

export type Capitulo99 = { readonly colombia: ReadonlyArray<Fila99>; readonly exenciones: ReadonlyArray<Fila99>; readonly medidas: ReadonlyArray<Fila99> }

/** Recargo por Colombia, exenciones y medidas que suman derecho y pueden tocar el capítulo del código. */
export function filasPara(filas: ReadonlyArray<Fila99>, codigo: string): Capitulo99 {
  const capitulo = codigo.slice(0, 2)
  const exentas = new Set(EXENCIONES.filter((e) => e.capitulos?.includes(capitulo) ?? true).map((e) => e.n))
  const familias = SECTORIALES.filter((s) => s.capitulos.includes(capitulo))
  return {
    colombia: filas.filter(esDeColombia),
    exenciones: filas.filter((f) => exentas.has(f.n)),
    medidas: filas.filter((f) => f.g.includes('%') && !DE_OTRO_PAIS.test(f.d) && familias.some((s) => s.prefijos.test(f.n))),
  }
}
