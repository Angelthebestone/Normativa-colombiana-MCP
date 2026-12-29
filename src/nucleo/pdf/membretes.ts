// Membrete de página: solo bordes, y solo si el PDF tiene al menos 3 páginas (medido el 2026-12-29).
const MINIMO_PAGINAS = 3
const PRIMERAS = 6
const ULTIMAS = 3

/** Quita líneas de encabezado o pie que se repiten iguales. Un PDF de 2 páginas no se toca. */
export function sinMembretesDePagina(paginas: ReadonlyArray<string>): string {
  if (paginas.length < MINIMO_PAGINAS) return paginas.join('\n')
  const hojas = paginas.map((p) => p.split('\n'))
  const cuenta = new Map<string, number>()
  for (const lineas of hojas) {
    const borde = new Set([...lineas.slice(0, PRIMERAS), ...lineas.slice(-ULTIMAS)].map((l) => l.trim()).filter(Boolean))
    for (const linea of borde) cuenta.set(linea, (cuenta.get(linea) ?? 0) + 1)
  }
  const minimo = Math.max(MINIMO_PAGINAS, Math.ceil(paginas.length / 2))
  const membrete = new Set([...cuenta].filter(([, n]) => n >= minimo).map(([l]) => l))
  return hojas
    .map((lineas) =>
      lineas
        .filter((linea, i) => {
          const enBorde = i < PRIMERAS || i >= lineas.length - ULTIMAS
          return !(enBorde && membrete.has(linea.trim()))
        })
        .join('\n'),
    )
    .join('\n')
}
