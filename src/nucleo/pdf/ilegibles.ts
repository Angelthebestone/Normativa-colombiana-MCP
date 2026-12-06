/** Páginas sin /ToUnicode: se marcan ilegibles en vez de inventar texto (24 de 67 en la CREG 174 de 2021, medido el 2026-12-04). */

export type PaginasSinTexto = {
  /** Números 1-based, como los cuenta el lector y como los entiende `#page=N`. */
  readonly paginas: ReadonlyArray<number>
  readonly total: number
}

const MAXIMO_LISTADAS = 12

export function avisoPaginasSinTexto(
  { paginas, total }: PaginasSinTexto,
  enlaceDe: (pagina: number) => string,
): string {
  const primera = paginas[0]
  if (primera === undefined) return ''
  const listadas = paginas.slice(0, MAXIMO_LISTADAS).join(', ')
  const resto = paginas.length - MAXIMO_LISTADAS
  return (
    `Páginas con texto sin leer: ${paginas.length} de ${total} (${listadas}${resto > 0 ? ` y ${resto} más` : ''}). ` +
    'Sus fuentes no traen el mapa de caracteres y ese texto no se inventa: ' +
    `ábrelas en ${enlaceDe(primera)}.`
  )
}
