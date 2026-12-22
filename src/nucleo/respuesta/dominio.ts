const TOPE_DOMINIO = 8_000

export type Elemento = { readonly titulo: string; readonly lineas: ReadonlyArray<string>; readonly ref: string }

type Fuente = { readonly clave: string; readonly nombre: string }

export type ResultadoFuente = Fuente & ({ readonly elementos: ReadonlyArray<Elemento>; readonly hayMas: boolean; readonly nota?: string } | { readonly fallo: string })

export type Listado = {
  readonly filtros: string
  readonly fuentes: ReadonlyArray<ResultadoFuente>
  readonly pagina: number
  readonly sobreVacio: string
  readonly advertencia: string
}

export type Ficha = {
  readonly fuente: Fuente
  readonly titulo: string
  readonly campos: ReadonlyArray<readonly [string, string]>
  readonly pie: ReadonlyArray<string>
}

const primeraLinea = (modo: string, fuentes: ReadonlyArray<Fuente>): string =>
  `Modo: ${modo}. Fuentes: ${fuentes.map((f) => `${f.nombre} (${f.clave})`).join(', ')}.`

function cabeceraDeFuente(r: ResultadoFuente, pagina: number, sobreVacio: string): string {
  if ('fallo' in r) return `${r.nombre} FALLÓ: ${r.fallo} No es un vacío: no se sabe qué publica; reintenta más tarde.`
  const nota = r.nota ? ` ${r.nota}` : ''
  if (!r.elementos.length) return `${r.nombre} respondió vacío para estos filtros (página ${pagina}). ${sobreVacio}${nota}`
  return `${r.nombre}: ${r.elementos.length} en la página ${pagina}; ${r.hayMas ? `hay más: pide pagina=${pagina + 1}` : 'no hay más páginas'}.${nota}`
}

const textoDe = (e: Elemento, n: number): string =>
  [`${n}. ${e.titulo}`, ...e.lineas.map((l) => `   ${l}`), `   ref: ${e.ref}`].join('\n')

const avisoDeRecorte = (total: number, quedan: number, pagina: number): string =>
  `Recorté ${total - quedan} de ${total} elementos para no pasar de ${TOPE_DOMINIO} caracteres: repite con limite=${Math.max(1, quedan)} y avanza con pagina (ahora ${pagina}).`

/** Quita elementos del final hasta que el listado quepa en el tope; si quitó, lo dice. */
function acotar(cabeza: string, elementos: ReadonlyArray<string>, cola: string, pagina: number): string {
  const total = elementos.length
  const con = (k: number): string => [cabeza, ...elementos.slice(0, k), ...(k < total ? [avisoDeRecorte(total, k, pagina)] : []), cola].join('\n\n')
  let k = total
  while (k > 0 && con(k).length > TOPE_DOMINIO) k--
  return con(k)
}

export function escribirListadoDeDominio(l: Listado): string {
  const cabeza = [
    primeraLinea('búsqueda', l.fuentes),
    `Filtros: ${l.filtros}.`,
    ...(l.fuentes.every((f) => 'fallo' in f) ? ['Fallaron todas las fuentes consultadas: no se sabe si hay registros; no es un vacío.'] : []),
    ...l.fuentes.map((f) => cabeceraDeFuente(f, l.pagina, l.sobreVacio)),
  ].join('\n')
  return acotar(cabeza, l.fuentes.flatMap((f) => ('fallo' in f ? [] : f.elementos)).map((e, i) => textoDe(e, i + 1)), l.advertencia, l.pagina)
}

const avisoDeCampo = (quitados: number): string => ` [Recorté ${quitados} caracteres de este campo para no pasar de ${TOPE_DOMINIO}.]`

type Campo = readonly [string, string]

// Una lista se corta por renglón, para no partir un enlace.
function recortarA(valor: string, tope: number): string {
  if (valor.length <= tope) return valor
  const renglon = valor.lastIndexOf('\n', tope)
  const corte = renglon > 0 ? renglon : tope
  return `${valor.slice(0, corte)}${avisoDeCampo(valor.length - corte)}`
}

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
