// Membrete de página: solo bordes, y solo si el PDF tiene al menos 3 páginas (medido el 2026-12-29).
const MINIMO_PAGINAS = 3
const PRIMERAS = 6
const ULTIMAS = 3
// La carátula escribe más abajo datos que el membrete repite («Número único de radicación»): en la página 1 se miran menos renglones.
const PRIMERAS_DE_CARATULA = 5

const repetidos = (hojas: ReadonlyArray<ReadonlyArray<string>>): ReadonlySet<string> => {
  const cuenta = new Map<string, number>()
  for (const lineas of hojas) {
    const borde = new Set([...lineas.slice(0, PRIMERAS), ...lineas.slice(-ULTIMAS)].map((l) => l.trim()).filter(Boolean))
    for (const linea of borde) cuenta.set(linea, (cuenta.get(linea) ?? 0) + 1)
  }
  const minimo = Math.max(MINIMO_PAGINAS, Math.ceil(hojas.length / 2))
  return new Set([...cuenta].filter(([, n]) => n >= minimo).map(([l]) => l))
}

/** Quita líneas de encabezado o pie que se repiten iguales. Un PDF de 2 páginas no se toca. */
export function sinMembretesDePagina(paginas: ReadonlyArray<string>): string {
  if (paginas.length < MINIMO_PAGINAS) return paginas.join('\n')
  const hojas = paginas.map((p) => p.split('\n'))
  const membrete = repetidos(hojas)
  const limpias = hojas.map((lineas, pagina) => {
    const primeras = pagina ? PRIMERAS : PRIMERAS_DE_CARATULA
    return lineas.filter((linea, i) => !((i < primeras || i >= lineas.length - ULTIMAS) && membrete.has(linea.trim())))
  })
  return limpias.map((lineas) => lineas.join('\n')).join('\n')
}
