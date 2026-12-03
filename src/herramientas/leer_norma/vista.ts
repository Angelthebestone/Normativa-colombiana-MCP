/**
 * El orden de lectura de una norma: identificación, epígrafe y artículos
 * enteros. Los considerandos y el historial solo salen si se piden.
 */
import type { NotaDeArticulo } from '../../fuentes/normas/tipos.ts'
import { mencionesDe } from '../../nucleo/citas/menciones.ts'
import { articuloPorNumero, buscarBloques, paginar, parrafos, type Bloque } from '../../nucleo/documento.ts'
import { historial } from '../../nucleo/parse/historial.ts'
import { advertenciasVigencia } from '../../nucleo/parse/vigencia.ts'
import type { Cargada } from './cargada.ts'

export type Vista = {
  readonly articulo?: string | undefined
  readonly buscar?: string | undefined
  readonly seccion?: 'considerandos' | 'historial' | undefined
  readonly desde: number
  readonly limite: number
  /** La ref en texto, para escribir la llamada del trozo siguiente. */
  readonly ref: string
}

const EPIGRAFE_MAXIMO = 1500
/** Por debajo de esto no son considerandos, es la fórmula («EL CONGRESO DE COLOMBIA DECRETA»). */
const CONSIDERANDOS_MINIMOS = 600
const ROTULOS_LISTADOS = 40

const recortar = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max)}…` : s)

function listaDeRotulos(bloques: ReadonlyArray<Bloque>): string {
  const rotulos = bloques.map((b) => b.rotulo)
  const resto = rotulos.length - ROTULOS_LISTADOS
  return `${rotulos.slice(0, ROTULOS_LISTADOS).join(', ')}${resto > 0 ? ` … y ${resto} más (último: ${rotulos.at(-1)})` : ''}`
}

/** Las anotaciones que la fuente publica aparte para los artículos mostrados. */
function notasDe(notas: ReadonlyArray<NotaDeArticulo>, bloques: ReadonlyArray<Bloque>): string[] {
  const mostrados = new Set(bloques.map((b) => b.rotulo.toLowerCase()))
  return notas
    .filter((n) => mostrados.has(n.articulo.toLowerCase()))
    .map((n) => `Nota de la fuente, ${n.articulo}: ${n.nota}`)
}

/** Texto de los bloques con las advertencias de vigencia y las remisiones que contienen. */
function cuerpo(c: Cargada, bloques: ReadonlyArray<Bloque>): string {
  const texto = bloques.map((b) => b.texto).join('\n\n')
  const menciones = mencionesDe(texto, c.identidad)
  const avisos = [...advertenciasVigencia(texto), ...notasDe(c.lectura.notas ?? [], bloques)]
  return [
    ...avisos,
    '',
    texto,
    ...(menciones.length ? ['', `Este texto menciona: ${menciones.join('; ')} (léelas con leer_norma y cita).`] : []),
  ].join('\n')
}

function pagina(c: Cargada, bloques: ReadonlyArray<Bloque>, v: Vista, extra: string): string {
  const p = paginar(bloques, v.desde, v.limite)
  if (!p.bloques.length) return `desde=${v.desde} está más allá del final: hay ${p.total} bloques (desde=0 a ${p.total - 1}).`
  const sigue =
    p.siguiente === null
      ? 'No quedan más.'
      : `Trozo siguiente: leer_norma con ref="${v.ref}"${extra}, desde=${p.siguiente}.`
  const rango = `${p.bloques[0]!.rotulo} a ${p.bloques.at(-1)!.rotulo} (${p.bloques.length} de ${p.total} bloques)`
  return `${rango}\n${cuerpo(c, p.bloques)}\n\n${sigue}`
}

function notasDeHistorial(c: Cargada, v: Vista): string {
  if (!v.ref.startsWith('gestor:')) return 'El historial de notas solo se lee de normas del Gestor Normativo (ref gestor:<id>).'
  const bloque = v.articulo ? articuloPorNumero(c.documento.bloques, v.articulo) : null
  if (v.articulo && !bloque) return `No encontré el artículo ${v.articulo}.`
  const cambios = historial(bloque?.texto ?? c.lectura.texto)
  const donde = bloque ? `el ${bloque.rotulo}` : 'esta norma'
  if (!cambios.length) {
    return `Las notas del Gestor no registran cambios sobre ${donde}. Eso NO equivale a que siga intacto: el portal no siempre anota las reformas.`
  }
  const lineas = cambios.map(
    (x) =>
      `- ${x.accion.toUpperCase()}${x.norma ? ` por ${x.norma} de ${x.anio}` : ''}${x.articulo ? `, artículo ${x.articulo}` : ''}\n  Nota literal: «${x.literal}»`,
  )
  return (
    `${cambios.length} cambio(s) anotados sobre ${donde}, en el orden del documento:\n${lineas.join('\n')}\n\n` +
    'Son las notas del propio portal, citadas tal cual; no se deduce cuál rige hoy.'
  )
}

function articuloPedido(c: Cargada, numero: string): string {
  const bloque = articuloPorNumero(c.documento.bloques, numero)
  if (!bloque) return `No encontré el artículo ${numero}. Bloques de esta norma: ${listaDeRotulos(c.documento.bloques)}.`
  return cuerpo(c, [bloque])
}

function busqueda(c: Cargada, termino: string, v: Vista): string {
  const hallados = buscarBloques(c.documento.bloques, termino)
  if (!hallados.length) {
    return `Ningún artículo contiene "${termino}" (todos los términos, sobre ${c.documento.bloques.length} bloques). La búsqueda es literal: prueba otra forma de la palabra.`
  }
  const cabecera = `${hallados.length} bloque(s) contienen "${termino}": ${listaDeRotulos(hallados)}.`
  return `${cabecera}\n\n${pagina(c, hallados, v, `, buscar="${termino}"`)}`
}

/** Lo que se pidió y esta combinación no usa: callarlo sería contestar a otra pregunta. */
function ignorados(v: Vista): string[] {
  if (v.seccion === 'considerandos') return [v.articulo ? 'articulo' : '', v.buscar ? 'buscar' : ''].filter(Boolean)
  const sobraBuscar = v.buscar && (v.seccion === 'historial' || v.articulo)
  return sobraBuscar ? ['buscar'] : []
}

/** El contenido que corresponde a lo pedido; considerandos e historial van antes que artículo y búsqueda. */
function contenido(c: Cargada, v: Vista): string {
  if (v.seccion === 'historial') return notasDeHistorial(c, v)
  if (v.seccion === 'considerandos') {
    const bloques = parrafos(c.documento.considerandos)
    return bloques.length ? pagina(c, bloques, v, ', seccion="considerandos"') : 'No se reconocieron considerandos en esta norma.'
  }
  if (v.articulo) return articuloPedido(c, v.articulo)
  if (v.buscar) return busqueda(c, v.buscar, v)
  return pagina(c, c.documento.bloques, v, '')
}

export function vista(c: Cargada, v: Vista): string {
  const { epigrafe, considerandos } = c.documento
  const aviso =
    v.seccion !== 'considerandos' && considerandos.length >= CONSIDERANDOS_MINIMOS
      ? `\nConsiderandos: ${considerandos.length} caracteres, no incluidos. Pídelos con seccion="considerandos".`
      : ''
  const sobran = ignorados(v)
  const ignorado = sobran.length ? `\nSe ignoró ${sobran.join(' y ')}: no se combina con lo demás que pediste.` : ''
  return `${recortar(epigrafe, EPIGRAFE_MAXIMO)}${aviso}${ignorado}\n\n${contenido(c, v)}`
}
