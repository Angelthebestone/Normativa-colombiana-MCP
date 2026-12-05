/**
 * Las páginas de un PDF en las que algún glifo no se pudo convertir en texto, porque su
 * fuente no trae el mapa de caracteres (`/ToUnicode`), y el total de páginas del documento.
 * El texto que falta no se inventa: esta línea dice cuáles son y dónde verlas.
 *
 * Medido el 2026-12-04 en la Resolución CREG 174 de 2021 (corpus del diferencial): 24 de 67
 * páginas con fuentes Type0 sin `/ToUnicode`; pdf.js rellenaba ese hueco con 3.530
 * caracteres de basura («´3RU HILFLHQFLD») y este lector las marca sin transcribirlas.
 */

export type PaginasSinTexto = {
  /** Números 1-based, como los cuenta el lector y como los entiende `#page=N`. */
  readonly paginas: ReadonlyArray<number>
  readonly total: number
}

// Doce números caben en una línea y dejan ver el patrón; el resto se cuenta.
const MAXIMO_LISTADAS = 12

/**
 * Una línea con las páginas que quedaron sin leer y el enlace con el que verlas.
 * `enlaceDe` arma la URL de una página: el PDF admite `#page=N` y una ficha HTML no.
 */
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
