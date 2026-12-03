/**
 * El orden de lectura de una providencia: los bloques enteros en el orden del
 * documento, la parte que se pide y los que contienen unos términos.
 *
 * Cada bloque viaja bajo el rótulo de SU parte de la providencia —las
 * consideraciones de la mayoría, o el voto particular de quien no la comparte—,
 * porque devolver un pasaje sin decir de cuál sale es la vía directa a atribuirle
 * a la Sala lo que dijo un magistrado a título propio, y ese error no se ve: el
 * texto es auténtico. La URL va una sola vez, en la cabecera.
 */
import { buscarBloques, paginar, parrafos, type Bloque } from '../../nucleo/documento.ts'
import { mapaDeSecciones, type ClaveTramo, type Tramo } from '../../nucleo/parse/secciones.ts'
import type { Cargada } from './cargada.ts'

export type Vista = {
  readonly seccion?: ClaveTramo | undefined
  readonly buscar?: string | undefined
  readonly desde: number
  readonly limite: number
  /** La llamada que pide el trozo que empieza en `desde`, escrita para copiarla. */
  readonly reanudar: (desde: number) => string
}

type BloqueDeProvidencia = Bloque & { readonly seccion: ClaveTramo; readonly etiqueta: string }

/**
 * Un párrafo mayor se parte por renglón, nunca por carácter: es lo que impide
 * que un PDF sin líneas en blanco devuelva el documento entero de una vez. El
 * umbral es constante —y no `limite_caracteres`— para que los índices de bloque
 * no cambien entre llamadas con límites distintos.
 */
const MAXIMO_BLOQUE = 2_000
const MITAD_BLOQUE = MAXIMO_BLOQUE / 2
const TRAMOS_EN_ESTRUCTURA = 10

/** Un párrafo que no cabe en un bloque, partido por renglón o por punto seguido. */
function partirLargo(texto: string): string[] {
  const partes: string[] = []
  let inicio = 0
  while (inicio < texto.length) {
    let fin = Math.min(inicio + MAXIMO_BLOQUE, texto.length)
    if (fin < texto.length) {
      const renglon = texto.lastIndexOf('\n', fin)
      const punto = texto.lastIndexOf('. ', fin)
      if (renglon > inicio + MITAD_BLOQUE) fin = renglon
      else if (punto > inicio + MITAD_BLOQUE) fin = punto + 1
    }
    partes.push(texto.slice(inicio, fin).trim())
    inicio = fin
  }
  return partes.filter(Boolean)
}

/** Los párrafos del documento entero, en orden, cada uno con la parte de la que sale. */
function bloquesDe(texto: string, mapa: ReadonlyArray<Tramo>): BloqueDeProvidencia[] {
  const bloques: BloqueDeProvidencia[] = []
  let numero = 0
  for (const tramo of mapa) {
    for (const parrafo of parrafos(texto.slice(tramo.desde, tramo.hasta))) {
      const partes = partirLargo(parrafo.texto)
      numero++
      for (const [i, cuerpo] of partes.entries()) {
        bloques.push({
          rotulo: partes.length > 1 ? `Párrafo ${numero} (parte ${i + 1} de ${partes.length})` : `Párrafo ${numero}`,
          texto: cuerpo,
          seccion: tramo.clave,
          etiqueta: tramo.etiqueta,
        })
      }
    }
  }
  return bloques
}

function estructura(mapa: ReadonlyArray<Tramo>): string {
  const dichos = mapa.slice(0, TRAMOS_EN_ESTRUCTURA).map((t) => `${t.etiqueta} (${t.hasta - t.desde} car.)`)
  const resto = mapa.length - TRAMOS_EN_ESTRUCTURA
  return `Estructura: ${dichos.join(' · ')}${resto > 0 ? ` · … y ${resto} parte(s) más` : ''}`
}

/** Cada bloque bajo el rótulo de su parte, que se repite solo cuando cambia. */
function cuerpoDe(bloques: ReadonlyArray<BloqueDeProvidencia>): string {
  const lineas: string[] = []
  let parte = ''
  for (const b of bloques) {
    if (b.etiqueta !== parte) {
      parte = b.etiqueta
      lineas.push(`--- ${parte} ---`)
    }
    lineas.push(b.texto)
  }
  return lineas.join('\n\n')
}

const caracteres = (bloques: ReadonlyArray<Bloque>): number => bloques.reduce((n, b) => n + b.texto.length, 0)

function pagina(bloques: ReadonlyArray<BloqueDeProvidencia>, v: Vista, contexto: string): string {
  const p = paginar(bloques, v.desde, v.limite)
  const [primero, ultimo] = [p.bloques[0], p.bloques.at(-1)]
  if (!primero || !ultimo) {
    return `${contexto}\ndesde=${v.desde} está más allá del final: hay ${p.total} bloques, de 0 a ${p.total - 1}.`
  }
  const quedan = caracteres(bloques.slice(p.siguiente ?? bloques.length))
  const cabecera = [
    contexto,
    // El índice es el de la lista que se pagina (los hallazgos, si se busca), no el párrafo del documento.
    `Bloques ${v.desde} a ${v.desde + p.bloques.length - 1} de ${p.total}; ${primero.rotulo} a ${ultimo.rotulo}: ` +
      `${caracteres(p.bloques)} caracteres` +
      (p.siguiente === null ? '; no quedan más.' : `; quedan ${quedan}.`),
    ...(p.siguiente === null ? [] : [`Trozo siguiente: ${v.reanudar(p.siguiente)}.`]),
  ].join('\n')
  return `${cabecera}\n\n${cuerpoDe(p.bloques)}`
}

function busqueda(bloques: ReadonlyArray<BloqueDeProvidencia>, v: Vista): string {
  const termino = v.buscar ?? ''
  const hallados = buscarBloques(bloques, termino)
  if (!hallados.length) {
    return (
      `Ningún bloque contiene "${termino}" (todos los términos, sobre los ${bloques.length} bloques de la ` +
      'providencia). La búsqueda es literal y sin tildes: prueba otra forma de la palabra.'
    )
  }
  const partes = [...new Set(hallados.map((b) => b.etiqueta))]
  // Que los bloques salgan de partes distintas es donde se atribuye a la mayoría un voto suelto.
  const aviso =
    partes.length > 1
      ? `\n\nATENCIÓN: los bloques salen de ${partes.length} partes de la providencia (${partes.join('; ')}). ` +
        'Cada uno va bajo el rótulo de la suya: solo las consideraciones de la mayoría son doctrina de la Sala.'
      : ''
  const contexto = `${hallados.length} de los ${bloques.length} bloques contienen "${termino}".${aviso}`
  return pagina(hallados, v, contexto)
}

function porSeccion(bloques: ReadonlyArray<BloqueDeProvidencia>, v: Vista): string {
  const deLaParte = bloques.filter((b) => b.seccion === v.seccion)
  if (!deLaParte.length) {
    const hay = [...new Set(bloques.map((b) => b.seccion))]
    return `No encontré la sección "${v.seccion}". Esta providencia trae: ${hay.join(', ')}.`
  }
  const contexto =
    `Sección "${v.seccion}": ${deLaParte.length} bloques, ${caracteres(deLaParte)} caracteres de los ` +
    `${caracteres(bloques)} de la providencia.`
  return pagina(deLaParte, v, contexto)
}

/** El texto de la providencia, acotado a lo que se pidió. */
export function vista(c: Cargada, v: Vista): string {
  const mapa = mapaDeSecciones(c.texto, c.encabezado)
  const bloques = bloquesDe(c.texto, mapa)
  const cabecera = [c.cabecera.join('\n'), estructura(mapa)].join('\n')
  const cuerpo = v.buscar
    ? busqueda(bloques, v)
    : v.seccion
      ? porSeccion(bloques, v)
      : pagina(bloques, v, `Texto total: ${caracteres(bloques)} caracteres en ${bloques.length} bloques.`)
  return `${cabecera}\n\n${cuerpo}`
}
