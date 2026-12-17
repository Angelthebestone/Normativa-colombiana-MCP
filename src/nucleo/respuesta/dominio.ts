/** Formato común de las herramientas de dominio: cada fuente distingue vacío, fallo y desactivación. */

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

/** Tope común que recorta solo los k campos más largos, con el menor k que cabe; el aviso cuenta. O(c log c). Si nada cabe, 0. */
function topePorCampo(campos: ReadonlyArray<Campo>, fijo: number): number {
  const largos = campos.map(([, v]) => v.length).sort((a, b) => b - a)
  const aviso = avisoDeCampo(largos[0] ?? 0).length
  let resto = campos.reduce((t, [etiqueta, valor]) => t + etiqueta.length + 3 + valor.length, fijo)
  for (let k = 1; k <= largos.length; k += 1) {
    const largo = largos[k - 1] ?? 0
    resto -= largo
    const tope = Math.floor((TOPE_DOMINIO - resto - k * aviso) / k)
    if (tope >= (largos[k] ?? 0)) return Math.min(tope, largo - 1)
  }
  return 0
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
