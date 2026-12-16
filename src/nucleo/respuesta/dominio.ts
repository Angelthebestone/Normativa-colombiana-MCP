/**
 * El formato común de las herramientas de dominio: modo y fuentes en la primera línea, conteos, listado
 * corto con `ref`, una sección por fuente que distingue vacío, fallo y desactivación, y tope de caracteres.
 */

// Medido para siete herramientas el 2026-12-15: lo que un modelo lee de una vez sin perder el hilo.
export const TOPE_DOMINIO = 8_000

export type Elemento = { readonly titulo: string; readonly lineas: ReadonlyArray<string>; readonly ref: string }

type Fuente = { readonly clave: string; readonly nombre: string }

export type ResultadoFuente =
  | (Fuente & { readonly clase: 'resultados'; readonly elementos: ReadonlyArray<Elemento>; readonly hayMas: boolean; readonly nota?: string })
  | (Fuente & { readonly clase: 'vacio'; readonly nota?: string })
  | (Fuente & { readonly clase: 'fallo'; readonly motivo: string })
  | (Fuente & { readonly clase: 'desactivada' })

export type Listado = {
  readonly filtros: string
  readonly fuentes: ReadonlyArray<ResultadoFuente>
  readonly pagina: number
  /** Qué se infiere de un vacío en este dominio: nunca que el hecho no exista. */
  readonly sobreVacio: string
  readonly advertencia: string
}

export type Ficha = {
  readonly fuente: Fuente
  readonly titulo: string
  readonly campos: ReadonlyArray<readonly [string, string]>
  readonly pie: ReadonlyArray<string>
}

const nombreDe = (f: Fuente): string => `${f.nombre} (${f.clave})`

const primeraLinea = (modo: string, fuentes: ReadonlyArray<Fuente>): string =>
  `Modo: ${modo}. Fuentes: ${fuentes.map(nombreDe).join(', ')}.`

function cabeceraDeFuente(r: ResultadoFuente, pagina: number, sobreVacio: string): string {
  switch (r.clase) {
    case 'resultados': {
      const mas = r.hayMas ? `hay más: pide pagina=${pagina + 1}` : 'no hay más páginas'
      return `${r.nombre}: ${r.elementos.length} en la página ${pagina}; ${mas}.${r.nota ? ` ${r.nota}` : ''}`
    }
    case 'vacio':
      return `${r.nombre} respondió vacío para estos filtros (página ${pagina}). ${sobreVacio}${r.nota ? ` ${r.nota}` : ''}`
    case 'fallo':
      return `${r.nombre} FALLÓ: ${r.motivo} No es un vacío: no se sabe qué publica; reintenta más tarde.`
    case 'desactivada':
      return `${r.nombre} está DESACTIVADA en esta instalación (FUENTES): no se consultó. No es un vacío ni un fallo.`
    default: {
      const imposible: never = r
      return imposible
    }
  }
}

const textoDe = (e: Elemento, n: number): string =>
  [`${n}. ${e.titulo}`, ...e.lineas.map((l) => `   ${l}`), `   ref: ${e.ref}`].join('\n')

/** Quita elementos del final hasta caber en el tope y lo dice: nunca se recorta en silencio. O(n). */
function acotar(partes: { cabeza: string; elementos: ReadonlyArray<string>; cola: string }, pagina: number): string {
  const cabe = (k: number): boolean => [partes.cabeza, ...partes.elementos.slice(0, k), partes.cola].join('\n\n').length <= TOPE_DOMINIO
  let k = partes.elementos.length
  while (k > 0 && !cabe(k)) k -= 1
  if (k === partes.elementos.length) return [partes.cabeza, ...partes.elementos, partes.cola].join('\n\n')
  const aviso =
    `Recorté ${partes.elementos.length - k} de ${partes.elementos.length} elementos para no pasar de ` +
    `${TOPE_DOMINIO} caracteres: repite con limite=${Math.max(1, k)} y avanza con pagina (ahora ${pagina}).`
  return [partes.cabeza, ...partes.elementos.slice(0, k), aviso, partes.cola].join('\n\n')
}

/** El listado de una búsqueda de dominio; si fallan todas las fuentes, lo dice en la segunda línea. */
export function escribirListadoDeDominio(l: Listado): string {
  const consultadas = l.fuentes.filter((f) => f.clase !== 'desactivada')
  const todasFallan = consultadas.length > 0 && consultadas.every((f) => f.clase === 'fallo')
  const cabeza = [
    primeraLinea('búsqueda', l.fuentes),
    `Filtros: ${l.filtros}.`,
    ...(todasFallan ? ['Fallaron todas las fuentes consultadas: no se sabe si hay registros; no es un vacío.'] : []),
    ...l.fuentes.map((f) => cabeceraDeFuente(f, l.pagina, l.sobreVacio)),
  ].join('\n')
  const elementos = l.fuentes.flatMap((f) => (f.clase === 'resultados' ? f.elementos : []))
  return acotar({ cabeza, elementos: elementos.map((e, i) => textoDe(e, i + 1)), cola: l.advertencia }, l.pagina)
}

export function escribirFichaDeDominio(f: Ficha): string {
  return [
    primeraLinea('ficha', [f.fuente]),
    f.titulo,
    ...f.campos.map(([etiqueta, valor]) => `${etiqueta}: ${valor}`),
    '',
    ...f.pie,
  ].join('\n').slice(0, TOPE_DOMINIO)
}
