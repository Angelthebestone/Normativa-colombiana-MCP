import { sinTildes } from '../parse/texto.ts'
import { leerUrl } from '../url.ts'

/** Una fuente que falló no es una fuente vacía. */
export const lineaDeFallo = (nombre: string, fallo: string): string => `${nombre} FALLÓ: ${fallo.replace(/\.?$/, '.')} No es un vacío: no se sabe qué publica; reintenta más tarde.`

/** Qué campos de una ficha no publica la fuente; nada si están todos. */
export function lineaDeAusentes(campos: ReadonlyArray<readonly [string, string | undefined]>): ReadonlyArray<string> {
  const ausentes = campos.filter(([, v]) => v === undefined).map(([k]) => k.toLowerCase().replace(/\bsecop\b/g, 'SECOP'))
  return ausentes.length ? [`La fuente no publica: ${ausentes.join(', ')}.`] : []
}

const TOPE_DOMINIO = 8_000

export type Elemento = { readonly titulo: string; readonly lineas: ReadonlyArray<string>; readonly ref?: string }

type Fuente = { readonly clave: string; readonly nombre: string }

export type ResultadoFuente = Fuente & ({ readonly elementos: ReadonlyArray<Elemento>; readonly hayMas: boolean; readonly hallados?: number; readonly nota?: string } | { readonly fallo: string } | { readonly omitida: string })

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

const conClave = (fuentes: ReadonlyArray<Fuente>): string => fuentes.map((f) => `${f.nombre} (${f.clave})`).join(', ')

const primeraLinea = (modo: string, fuentes: ReadonlyArray<Fuente>): string =>
  `Modo: ${modo}. Fuentes: ${conClave(fuentes)}.`

type Respondida = Extract<ResultadoFuente, { readonly elementos: unknown }>

/** Las notas de varias fuentes sin repetir la que comparten, con las claves de quienes la dan. */
function notasDe(fuentes: ReadonlyArray<Respondida>): ReadonlyArray<string> {
  const notas = [...new Set(fuentes.flatMap((f) => f.nota ?? []))]
  const deQuien = (nota: string): string => fuentes.filter((f) => f.nota === nota).map((f) => f.clave).join(', ')
  return notas.map((nota) => (fuentes.length > 1 ? `(${deQuien(nota)}) ${nota}` : nota))
}

/** El estado de cada fuente: las que respondieron, agrupadas; las caídas y las no consultadas, cada una con su motivo. */
function estadoDeFuentes({ fuentes, pagina, sobreVacio }: Listado): ReadonlyArray<string> {
  const respondidas = fuentes.filter((f): f is Respondida => 'elementos' in f)
  const vacias = respondidas.filter((f) => !(f.hallados ?? f.elementos.length))
  const sinCupo = respondidas.filter((f) => !vacias.includes(f) && !f.elementos.length && f.hayMas)
  const visibles = respondidas.filter((f) => !vacias.includes(f) && !sinCupo.includes(f))
  return [
    ...visibles.map((f) => `${conClave([f])}: ${f.elementos.length} en la página ${pagina}; ${f.hayMas ? `hay más: pide pagina=${pagina + 1}` : 'no hay más páginas'}.${f.nota ? ` ${f.nota}` : ''}`),
    ...(sinCupo.length ? [[`Con resultados que no cupieron en esta página: ${conClave(sinCupo)}; pide pagina=${pagina + 1} o repite con su clave en fuente.`, ...notasDe(sinCupo)].join(' ')] : []),
    ...(vacias.length ? [[`Respondieron vacío para estos filtros (página ${pagina}): ${conClave(vacias)}. ${sobreVacio}`, ...notasDe(vacias)].join(' ')] : []),
    ...fuentes.flatMap((f) => ('fallo' in f ? [lineaDeFallo(f.nombre, f.fallo)] : 'omitida' in f ? [f.omitida] : [])),
  ]
}

const textoDe = (e: Elemento, n: number): string =>
  [`${n}. ${e.titulo}`, ...e.lineas.map((l) => `   ${l}`), ...(e.ref ? [`   ref: ${e.ref}`] : [])].join('\n')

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
    `Modo: búsqueda. Filtros: ${l.filtros}.`,
    ...(l.fuentes.some((f) => 'fallo' in f) && !l.fuentes.some((f) => 'elementos' in f) ? ['Fallaron todas las fuentes consultadas: no se sabe si hay registros; no es un vacío.'] : []),
    ...(l.fuentes.every((f) => 'omitida' in f) ? ['No se consultó ningún portal: no es un vacío.'] : []),
    ...estadoDeFuentes(l),
  ].join('\n')
  return acotar(cabeza, l.fuentes.flatMap((f) => ('elementos' in f ? f.elementos : [])).map((e, i) => textoDe(e, i + 1)), l.advertencia, l.pagina)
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

type Bloque = { readonly cabeza: ReadonlyArray<string>; readonly campos: ReadonlyArray<Campo>; readonly pie: ReadonlyArray<string> }

/** Escribe los bloques y, si no caben en el tope, recorta los campos más largos y lo dice. */
function escribirBloques(bloques: ReadonlyArray<Bloque>): string {
  const unir = (tope: number): string =>
    bloques.flatMap((b) => [...b.cabeza, ...b.campos.map(([etiqueta, valor]) => `${etiqueta}:${valor.startsWith('\n') ? '' : ' '}${recortarA(valor, tope)}`), ...b.pie]).join('\n')
  const completa = unir(Infinity)
  if (completa.length <= TOPE_DOMINIO) return completa
  const fijo = bloques.flatMap((b) => [...b.cabeza, ...b.pie]).join('\n').length
  return unir(topePorCampo(bloques.flatMap((b) => b.campos), fijo))
}

export const escribirFichaDeDominio = (f: Ficha): string =>
  escribirBloques([{ cabeza: [primeraLinea('ficha', [f.fuente]), f.titulo], campos: f.campos, pie: ['', ...f.pie] }])

export type Seccion = Fuente & (Pick<Ficha, 'titulo' | 'campos' | 'pie'> | { readonly aviso: string; readonly fallo?: true })

type FichaPorSecciones = { readonly modo?: string; readonly titulo: string; readonly secciones: ReadonlyArray<Seccion>; readonly pie: ReadonlyArray<string> }

const bloqueDe = (s: Seccion): Bloque => {
  const cabeza = ['', `## ${s.nombre} (${s.clave})`]
  if ('aviso' in s) return { cabeza: [...cabeza, s.aviso], campos: [], pie: [] }
  // La ficha de empresa repite el título en «Razón social», que es el campo que se compara entre fuentes.
  const repetido = s.campos.some(([etiqueta, valor]) => etiqueta === 'Razón social' && valor === s.titulo)
  return { cabeza: repetido ? cabeza : [...cabeza, s.titulo], campos: s.campos, pie: s.pie }
}

/** Una ficha con una sección por fuente; las vacías, caídas o apagadas también salen, con su motivo. */
export const escribirSecciones = ({ modo = 'ficha', titulo, secciones, pie }: FichaPorSecciones): string =>
  escribirBloques([{ cabeza: [primeraLinea(modo, secciones), titulo], campos: [], pie: [] }, ...secciones.map(bloqueDe), { cabeza: ['', ...pie], campos: [], pie: [] }])

function archivoDe(url: string): string {
  const crudo = url.split(/[?#]/)[0]!.split('/').pop() ?? ''
  try {
    return decodeURIComponent(crudo)
  } catch {
    return crudo // Un «%» suelto en el nombre no es un código: se lee tal cual.
  }
}

/** Avisa cuando el número de un epígrafe no es el del archivo que enlaza. */
export function advertenciaPortalRoto(epigrafe: string, url: string): string | null {
  const numero = /\b(?:ley|decreto|resolucion|circular|acuerdo|acto|auto|sentencia)\s+(?:n[ºo°.]*\s*)?(\d{1,6})\b/.exec(sinTildes(epigrafe).toLowerCase())?.[1]
  const delArchivo = [...archivoDe(url).matchAll(/\b\d{3,6}\b/g)].map(([n]) => n).filter((n) => !/^(19|20)\d{2}$/.test(n))
  if (!numero || !delArchivo.length || delArchivo.some((n) => n.includes(numero))) return null
  return `Advertencia: el número del epígrafe (${numero}) no coincide con el del archivo enlazado (${delArchivo[0]}): ${url}. Verifica antes de citar.`
}

const MANTENIMIENTO =
  /en mantenimiento|bajo mantenimiento|en construcci[oó]n|fuera de servicio|service unavailable|under maintenance|temporalmente no disponible|sitio no disponible/i

/** Por qué una respuesta no es el documento pedido, o `undefined` si puede serlo. */
export function diagnosticarRespuesta(pedida: string, { status, cabeceras, cuerpo }: { readonly status: number; readonly cabeceras: Record<string, string>; readonly cuerpo: string }): string | undefined {
  if (status >= 300 && status < 400) {
    const { location } = cabeceras
    if (!location) return `redirige con ${status} sin decir a dónde`
    return leerUrl(location, pedida)?.toString() === new URL(pedida).toString() ? `${status} que apunta a la misma URL (bucle)` : undefined
  }
  return MANTENIMIENTO.test(cuerpo.slice(0, 2000)) ? 'página de mantenimiento' : undefined
}
