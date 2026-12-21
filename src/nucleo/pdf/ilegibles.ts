export type PaginasSinTexto = {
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
