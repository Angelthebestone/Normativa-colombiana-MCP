import { conParagrafos, type PedidoParagrafos } from '../../nucleo/norma/paragrafos.ts'
import type { NotaDeArticulo } from '../../fuentes/normas/tipos.ts'
import { articuloPorNumero, buscarBloques, numeralesQueFaltan, numeroDeRotulo, paginar, parrafos, type Bloque, type Pagina } from '../../nucleo/norma/documento.ts'
import { avisosDeJerarquia } from '../../nucleo/norma/jerarquia.ts'
import { IMAGEN_NO_REPRODUCIDA } from '../../nucleo/parse/gestor.ts'
import { advertenciasVigencia } from '../../nucleo/parse/vigencia.ts'
import { compactar, type Notas } from '../../nucleo/respuesta/compacta.ts'
import { argumentosDeReanudacion } from '../../nucleo/respuesta/lectura.ts'
import { cortarNota, resumirNota } from '../../nucleo/parse/avance_juridico.ts'
import type { Cargada } from './cargada.ts'
import { notasDeHistorial } from './historial.ts'
import type { Seccion } from './pedido.ts'

export type Vista = {
  readonly articulos: ReadonlyArray<string>
  readonly buscar?: string | undefined
  readonly seccion?: Seccion | undefined
  readonly historialDesde?: number | undefined
  readonly desde: number
  readonly limite: number
  readonly ref: string
  readonly notas: Notas
  readonly cabecera: boolean
  readonly exacto: boolean
  readonly paragrafos: PedidoParagrafos
}

/** Un bloque ya compacto: `texto` es lo que mide `limite_caracteres`; `ver` y `original` no cuentan. */
type Compacto = Bloque & { readonly ver: string; readonly original: string }

const compacto = (b: Bloque, notas: Notas): Compacto => ({ rotulo: b.rotulo, original: b.texto, ...compactar(b.texto, notas) })

const EPIGRAFE_MAXIMO = 1500
// Por debajo de esto es la fórmula («EL CONGRESO DE COLOMBIA DECRETA»), no considerandos.
const CONSIDERANDOS_MINIMOS = 600
const ROTULOS_LISTADOS = 40
const SUGERIDOS = 5

// El Gestor anota en el encabezado «Reglamentado por el Decreto 306 de 1992» o «(Ley derogada a partir del…)» (medido el 2026-12-16).
const MARCA_DE_ENCABEZADO =
  /^\(?\s*(?:(?:Ley|Decreto|Resoluci[oó]n|Acuerdo|Circular)\s+)?(?:Reglamentad|Modificad|Derogad|Subrogad|Adicionad|Sustituid|Compilad|Suspendid|Declarad|Corregid|Aclarad)/i

const marcasDe = (texto: string): string[] => texto.split('\n').map((l) => l.trim()).filter((l) => MARCA_DE_ENCABEZADO.test(l))

const recortar = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max)}…` : s)

function listaDeRotulos(bloques: ReadonlyArray<Bloque>): string {
  const rotulos = bloques.map((b) => b.rotulo)
  const resto = rotulos.length - ROTULOS_LISTADOS
  return `${rotulos.slice(0, ROTULOS_LISTADOS).join(', ')}${resto > 0 ? ` … y ${resto} más (último: ${rotulos.at(-1)})` : ''}`
}

// Con notas="completas" la caja sale entera; si no, se resume: la marca queda y salen los títulos citados y los textos viejos.
function notasDe(notas: ReadonlyArray<NotaDeArticulo>, bloques: ReadonlyArray<Bloque>, modo: Notas): string[] {
  const mostrados = new Set(bloques.map((b) => b.rotulo.toLowerCase()))
  return notas
    .filter((n) => mostrados.has(n.articulo.toLowerCase()))
    .map((n) => `Nota de la fuente, ${n.articulo}: ${cortarNota(modo === 'completas' ? n.nota : resumirNota(n.nota))}`)
}

// El portal a veces publica un artículo sin uno de sus numerales: se dice y se remite al PDF, no se inventa.
function numeracionIncompleta(b: Compacto): string[] {
  const faltan = numeralesQueFaltan(b.original)
  if (!faltan.length) return []
  const cuales = faltan.map((n) => `numeral ${n}`).join(', ')
  return [
    `ATENCIÓN: en el ${b.rotulo} la numeración salta y falta el ${cuales}: no está en el texto de la fuente (puede haberse derogado u omitido al publicar). ` +
      'Contrástalo con el PDF oficial o con SUIN-Juriscol antes de citarlo.',
  ]
}

function imagenesOmitidas(b: Compacto, pdf: string | undefined): string[] {
  const n = b.original.split(IMAGEN_NO_REPRODUCIDA).length - 1
  if (!n) return []
  return [
    `ATENCIÓN: el ${b.rotulo} contiene ${n} tabla(s), fórmula(s) o gráfico(s) como imagen, que no se reproducen en ` +
      `texto; cada una va marcada con su enlace${pdf ? ` y el documento completo está en ${pdf}` : ''}.`,
  ]
}

// El art. 240 del E.T. trae «(21D)» y «(3UD)» por «(ID)» y «(UD)», símbolo dañado (medido el 2026-12-15): se marca, no se adivina.
function simbolosDanados(b: Compacto): string[] {
  // La «I» de la sigla también llega como «1»: «(21D)» es Σ + «ID».
  const sigla = (m: RegExpMatchArray): string => `(${(m[2] ?? '').replace(/1/g, 'I')})`
  const candidatos = [...b.original.matchAll(/\((\d)([A-Z1][A-Z]{1,3})\)/g)]
  // UTF-8 leído como Latin-1 en el origen («(UDÂ£», mismo artículo): se cita la secuencia, no se repara.
  const mojibake = [...b.original.matchAll(/\S{0,4}[ÂÃ][\u0080-¿]/g)].map((m) => m[0])
  // «(1IVA)» no es daño: Σ/≤ rotos llegan como 2 o 3 (art. 240 del ET, medido el 2026-12-15).
  const iDelanteraRedundante = (m: RegExpMatchArray): boolean => m[1] === '1' && (m[2] ?? '').startsWith('I')
  const danados = [
    ...new Set([
      ...candidatos.filter((m) => !iDelanteraRedundante(m) && b.original.includes(sigla(m))).map((m) => m[0]),
      ...mojibake,
    ]),
  ]
  if (!danados.length) return []
  return [
    `ATENCIÓN: en el ${b.rotulo}, ${danados.join(', ')} son secuencias dañadas en la fuente (un símbolo como Σ o ≤ ` +
      'mal convertido): no son cifras ni texto válido. Contrástalo con el PDF.',
  ]
}

function cuerpo(c: Cargada, bloques: ReadonlyArray<Compacto>, notas: Notas): string {
  const avisos = [
    ...advertenciasVigencia(bloques.map((b) => b.original).join('\n')),
    ...notasDe(c.lectura.notas ?? [], bloques, notas),
    ...bloques.flatMap(numeracionIncompleta),
    ...bloques.flatMap((b) => avisosDeJerarquia(c.identidad?.tipo, b.original).map((a) => `${b.rotulo} — ${a}`)),
    ...bloques.flatMap((b) => imagenesOmitidas(b, c.lectura.urlPdf)),
    ...bloques.flatMap(simbolosDanados),
  ]
  return [...avisos, ...bloques.flatMap((b) => [b.texto, b.ver])].filter(Boolean).join('\n')
}

/** Lo que distingue el trozo siguiente de una lectura del texto entero: la búsqueda o la sección que se pagina. */
type Paginado = { readonly buscar?: string; readonly seccion?: 'considerandos' }

function reanudacion(v: Vista, de: Paginado, siguiente: number): string {
  const args = [
    `ref="${v.ref}"`,
    ...(de.seccion ? [`seccion="${de.seccion}"`] : []),
    ...argumentosDeReanudacion({ buscar: de.buscar, exacto: v.exacto, notas: v.notas, cabecera: v.cabecera, limite: v.limite }),
  ]
  return `Trozo siguiente: norma con ${args.join(', ')}, desde=${siguiente}.`
}

function formatearPagina(c: Cargada, p: Pagina<Compacto>, v: Vista, de: Paginado): string {
  if (!p.bloques.length) return `desde=${v.desde} está más allá del final: hay ${p.total} bloques (desde=0 a ${p.total - 1}).`
  const sigue = p.siguiente === null ? 'No quedan más.' : reanudacion(v, de, p.siguiente)
  const rango = `${p.bloques[0]!.rotulo} a ${p.bloques.at(-1)!.rotulo} (${p.bloques.length} de ${p.total} bloques)`
  return `${rango}\n${cuerpo(c, p.bloques, v.notas)}\n${sigue}`
}

// El trozo se mide por el largo compactado: compactar cambia el largo y el crudo metería otros bloques.
function paginaPerezosa(c: Cargada, crudos: ReadonlyArray<Bloque>, v: Vista, de: Paginado): string {
  const elegidos: Compacto[] = []
  let usados = 0
  let i = v.desde
  while (i < crudos.length && (elegidos.length === 0 || usados < v.limite)) {
    const b = compacto(crudos[i]!, v.notas)
    elegidos.push(b)
    usados += b.texto.length
    i++
  }
  const p: Pagina<Compacto> = {
    bloques: elegidos,
    desde: v.desde,
    siguiente: i < crudos.length ? i : null,
    total: crudos.length,
  }
  return formatearPagina(c, p, v, de)
}

function pagina(c: Cargada, bloques: ReadonlyArray<Compacto>, v: Vista, de: Paginado): string {
  return formatearPagina(c, paginar(bloques, v.desde, v.limite), v, de)
}


const numeroDe = (b: Bloque): string => numeroDeRotulo(b.rotulo)

/** Vecinos por prefijo («2.4.1.9.*») en vez de 40 rótulos; es aproximado y lo dice. O(n·k), k niveles del número pedido. */
function sugerencia(bloques: ReadonlyArray<Bloque>, numero: string): string {
  const partes = numero.split('.')
  for (let n = partes.length - 1; n > 0; n--) {
    const prefijo = `${partes.slice(0, n).join('.')}.`
    const vecinos = bloques.filter((b) => numeroDe(b).startsWith(prefijo))
    if (!vecinos.length) continue
    const muestra = vecinos.slice(0, SUGERIDOS).map(numeroDe).join(', ')
    const resto = vecinos.length > SUGERIDOS ? ` … ${numeroDe(vecinos.at(-1)!)}` : ''
    return `Cercanos (aproximado, por prefijo ${prefijo}*): ${vecinos.length} artículo(s): ${muestra}${resto}.`
  }
  const primero = bloques[0]
  return primero ? `Esta norma tiene ${bloques.length} bloques, de «${primero.rotulo}» a «${bloques.at(-1)!.rotulo}».` : ''
}

function articuloPedido(c: Cargada, numero: string, v: Vista): string {
  const bloque = articuloPorNumero(c.documento.bloques, numero)
  if (!bloque) return `No encontré el artículo ${numero}. ${sugerencia(c.documento.bloques, numero)}`
  const parte = conParagrafos(bloque.texto, bloque.rotulo, v.paragrafos)
  const b = compacto({ rotulo: bloque.rotulo, texto: parte.texto }, v.notas)
  const excede =
    b.texto.length > v.limite
      ? `El ${b.rotulo} mide ${b.texto.length} caracteres; supera limite_caracteres=${v.limite} y se entrega entero (un artículo no se parte).`
      : ''
  return [parte.aviso, excede, b.texto ? cuerpo(c, [b], v.notas) : ''].filter(Boolean).join('\n')
}

function articulosPedidos(c: Cargada, numeros: ReadonlyArray<string>, v: Vista): string {
  return numeros.map((n) => articuloPedido(c, n, v)).join('\n')
}

function busqueda(c: Cargada, termino: string, v: Vista): string {
  const hallados = buscarBloques(
    c.documento.bloques.map((b) => compacto(b, v.notas)),
    termino,
    { exacto: v.exacto },
  )
  if (!hallados.length) {
    return `Ningún artículo contiene "${termino}" (todos los términos, sobre ${c.documento.bloques.length} bloques). Compara palabras completas sin palabras vacías${v.exacto ? ' (frase literal con exacto)' : ''}: prueba otra forma de la palabra.`
  }
  const cabecera = `${hallados.length} bloque(s) contienen "${termino}": ${listaDeRotulos(hallados)}.`
  return `${cabecera}\n${pagina(c, hallados, v, { buscar: termino })}`
}

function ignorados(v: Vista): string[] {
  if (v.seccion === 'considerandos') return [v.articulos.length ? 'articulos' : '', v.buscar ? 'buscar' : ''].filter(Boolean)
  const sobraBuscar = v.buscar && (v.seccion === 'historial' || v.articulos.length)
  // Con artículos o historial se pagina por artículo, no por bloque: `desde` no se usa.
  const sobraDesde = v.desde > 0 && (v.seccion === 'historial' || v.articulos.length > 0)
  return [...(sobraBuscar ? ['buscar'] : []), ...(sobraDesde ? ['desde'] : [])]
}

function contenido(c: Cargada, v: Vista): string {
  if (v.seccion === 'historial') return notasDeHistorial(c, v)
  if (v.seccion === 'considerandos') {
    const considerandos = parrafos(c.documento.considerandos)
    return considerandos.length
      ? paginaPerezosa(c, considerandos, v, { seccion: 'considerandos' })
      : 'No se reconocieron considerandos en esta norma.'
  }
  if (v.articulos.length) return articulosPedidos(c, v.articulos, v)
  if (v.buscar) return busqueda(c, v.buscar, v)
  return paginaPerezosa(c, c.documento.bloques, v, {})
}

export function vista(c: Cargada, v: Vista): string {
  const { epigrafe, considerandos } = c.documento
  const alInicio = v.cabecera || (!v.articulos.length && !v.buscar && !v.seccion && v.desde === 0)
  const aviso =
    alInicio && v.seccion !== 'considerandos' && considerandos.length >= CONSIDERANDOS_MINIMOS
      ? `\nConsiderandos: ${considerandos.length} caracteres, no incluidos. Pídelos con seccion="considerandos".`
      : ''
  const sobran = ignorados(v)
  const ignorado = sobran.length ? `\nSe ignoró ${sobran.join(' y ')}: no se combina con lo demás que pediste.` : ''
  const epigrafeVisible = alInicio ? compactar(recortar(epigrafe, EPIGRAFE_MAXIMO), 'completas').texto : ''
  const ocultos = [alInicio ? '' : epigrafe, v.seccion === 'considerandos' ? '' : considerandos].join('\n')
  const marcas = marcasDe(ocultos).map((m) => `Del encabezado: ${m}`)
  return [`${epigrafeVisible}${aviso}${ignorado}`.trim(), ...marcas, contenido(c, v)].filter(Boolean).join('\n')
}
