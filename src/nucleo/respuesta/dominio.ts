/**
 * El formato común de las herramientas de dominio: modo y fuentes en la primera línea, conteos, listado
 * corto con `ref`, una sección por fuente que distingue vacío, fallo y desactivación, y tope de caracteres.
 */

// Decisión de diseño, no medida: lo que un modelo lee de una vez sin perder el hilo.
const TOPE_DOMINIO = 8_000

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

const avisoDeRecorte = (total: number, quedan: number, pagina: number): string =>
  `Recorté ${total - quedan} de ${total} elementos para no pasar de ${TOPE_DOMINIO} caracteres: ` +
  `repite con limite=${Math.max(1, quedan)} y avanza con pagina (ahora ${pagina}).`

/** Quita elementos del final hasta caber en el tope, aviso incluido: nunca se recorta en silencio. */
function acotar(partes: { cabeza: string; elementos: ReadonlyArray<string>; cola: string }, pagina: number): string {
  const total = partes.elementos.length
  const prefijo = [0]
  for (const e of partes.elementos) prefijo.push((prefijo.at(-1) ?? 0) + e.length)
  // Longitud exacta del texto con k elementos: prefijo O(1) más el aviso y los separadores.
  const largoDe = (k: number): number => {
    const conAviso = k < total
    const cuantos = 2 + k + (conAviso ? 1 : 0)
    const aviso = conAviso ? avisoDeRecorte(total, k, pagina).length : 0
    return partes.cabeza.length + partes.cola.length + (prefijo[k] ?? 0) + aviso + (cuantos - 1) * 2
  }
  let k = total
  while (k > 0 && largoDe(k) > TOPE_DOMINIO) k -= 1
  return [partes.cabeza, ...partes.elementos.slice(0, k), ...(k < total ? [avisoDeRecorte(total, k, pagina)] : []), partes.cola].join('\n\n')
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

const avisoDeCampo = (quitados: number): string => ` [Recorté ${quitados} caracteres de este campo para no pasar de ${TOPE_DOMINIO}.]`

type Campo = readonly [string, string]

const recortarA = (valor: string, tope: number): string =>
  valor.length <= tope ? valor : `${valor.slice(0, tope)}${avisoDeCampo(valor.length - tope)}`

/**
 * El tope de caracteres que deja cada campo: el mayor con el que la ficha cabe. Búsqueda binaria sobre el tope,
 * O(c · log L) con c campos y L el campo más largo. Si ni con todos vacíos cabe, 0: el pie manda sobre el tope.
 */
function topePorCampo(campos: ReadonlyArray<Campo>, fijo: number): number {
  const largoCon = (tope: number): number => campos.reduce((t, [etiqueta, valor]) => t + etiqueta.length + 3 + recortarA(valor, tope).length, fijo)
  let bajo = 0
  let alto = Math.max(0, ...campos.map(([, v]) => v.length))
  while (bajo < alto) {
    const medio = Math.ceil((bajo + alto) / 2)
    if (largoCon(medio) <= TOPE_DOMINIO) bajo = medio
    else alto = medio - 1
  }
  return bajo
}

/** Si la ficha no cabe, se recortan los campos más largos a un tope común, cada uno con su aviso; el pie no se toca. */
export function escribirFichaDeDominio(f: Ficha): string {
  const cabeza = [primeraLinea('ficha', [f.fuente]), f.titulo]
  const cola = ['', ...f.pie]
  const unir = (campos: ReadonlyArray<Campo>): string =>
    [...cabeza, ...campos.map(([etiqueta, valor]) => `${etiqueta}: ${valor}`), ...cola].join('\n')
  const completa = unir(f.campos)
  if (completa.length <= TOPE_DOMINIO) return completa
  const fijo = [...cabeza, ...cola].join('\n').length
  const tope = topePorCampo(f.campos, fijo)
  return unir(f.campos.map(([etiqueta, valor]) => [etiqueta, recortarA(valor, tope)]))
}
