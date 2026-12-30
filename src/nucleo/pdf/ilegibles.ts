export type PaginasSinTexto = {
  readonly paginas: ReadonlyArray<number>
  readonly total: number
  /** Las páginas con alguna letra deducida de las demás fuentes del documento. */
  readonly deducidas?: ReadonlyArray<number>
}

const MAXIMO_LISTADAS = 12

export function avisoPaginasSinTexto(
  { paginas, total, deducidas = [] }: PaginasSinTexto,
  enlaceDe: (pagina: number) => string,
): string {
  const deduccion = deducidas.length ? `Las páginas ${deducidas.slice(0, MAXIMO_LISTADAS).join(', ')}${deducidas.length > MAXIMO_LISTADAS ? '…' : ''} traen letras que el PDF no identifica, deducidas de sus otras fuentes: contrasta las citas literales en ${enlaceDe(deducidas[0]!)}.` : ''
  const primera = paginas[0]
  if (primera === undefined) return deduccion
  const listadas = paginas.slice(0, MAXIMO_LISTADAS).join(', ')
  const resto = paginas.length - MAXIMO_LISTADAS
  return `${deduccion && `${deduccion}\n`}Páginas con texto sin leer: ${paginas.length} de ${total} (${listadas}${resto > 0 ? ` y ${resto} más` : ''}). Sus fuentes no traen el mapa de caracteres y ese texto no se inventa: ábrelas en ${enlaceDe(primera)}.`
}
