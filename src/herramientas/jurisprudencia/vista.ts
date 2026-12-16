import { buscarBloques, paginar, parrafos, type Bloque } from '../../nucleo/norma/documento.ts'
import { mapaDeSecciones, type ClaveTramo, type Tramo } from '../../nucleo/parse/secciones.ts'
import { compactar, type Notas } from '../../nucleo/respuesta/compacta.ts'
import type { Cargada } from './cargada.ts'

export type Vista = {
  readonly seccion?: ClaveTramo | undefined
  readonly buscar?: string | undefined
  readonly desde: number
  readonly limite: number
  readonly reanudar: (desde: number) => string
  readonly notas: Notas
  /** Con cabecera: rótulos de procedencia y estructura de partes antes del texto. */
  readonly cabecera: boolean
  readonly exacto: boolean
}

// `ver` no cuenta para `limite_caracteres`: es la línea de remisiones compacta del párrafo.
type BloqueDeProvidencia = Bloque & { readonly seccion: ClaveTramo; readonly etiqueta: string; readonly ver: string }

// Constante (no limite_caracteres) para que los índices de bloque no cambien entre llamadas.
const MAXIMO_BLOQUE = 2_000
const MITAD_BLOQUE = MAXIMO_BLOQUE / 2
const TRAMOS_EN_ESTRUCTURA = 10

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

// La numeración de párrafos no depende de `notas`: un párrafo que solo era una nota cuenta aunque quede vacío.
function bloquesDe(texto: string, mapa: ReadonlyArray<Tramo>, notas: Notas): BloqueDeProvidencia[] {
  const bloques: BloqueDeProvidencia[] = []
  let numero = 0
  for (const tramo of mapa) {
    for (const parrafo of parrafos(texto.slice(tramo.desde, tramo.hasta))) {
      const { texto: compacto, ver } = compactar(parrafo.texto, notas)
      const partes = partirLargo(compacto)
      numero++
      for (const [i, cuerpo] of partes.entries()) {
        bloques.push({
          rotulo: partes.length > 1 ? `Párrafo ${numero} (parte ${i + 1} de ${partes.length})` : `Párrafo ${numero}`,
          texto: cuerpo,
          seccion: tramo.clave,
          etiqueta: tramo.etiqueta,
          ver: i === partes.length - 1 ? ver : '',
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

function cuerpoDe(bloques: ReadonlyArray<BloqueDeProvidencia>): string {
  const lineas: string[] = []
  let parte = ''
  for (const b of bloques) {
    if (b.etiqueta !== parte) {
      parte = b.etiqueta
      lineas.push(`--- ${parte} ---`)
    }
    lineas.push(b.texto)
    if (b.ver) lineas.push(b.ver)
  }
  return lineas.join('\n')
}

const caracteres = (bloques: ReadonlyArray<Bloque>): number => bloques.reduce((n, b) => n + b.texto.length, 0)

function pagina(bloques: ReadonlyArray<BloqueDeProvidencia>, v: Vista, contexto: string): string {
  const p = paginar(bloques, v.desde, v.limite)
  const [primero, ultimo] = [p.bloques[0], p.bloques.at(-1)]
  if (!primero || !ultimo) {
    return `${contexto}\ndesde=${v.desde} está más allá del final: hay ${p.total} bloques, de 0 a ${p.total - 1}.`
  }
  const quedan = caracteres(bloques.slice(p.siguiente ?? bloques.length))
  // Una línea de rango y continuación; el contexto solo si dice algo (búsqueda, sección o cabecera pedida).
  const rango =
    `Bloques ${v.desde} a ${v.desde + p.bloques.length - 1} de ${p.total}; ${primero.rotulo} a ${ultimo.rotulo}: ` +
    `${caracteres(p.bloques)} caracteres` +
    (p.siguiente === null ? '; no quedan más.' : `; quedan ${quedan}. Trozo siguiente: ${v.reanudar(p.siguiente)}.`)
  return [contexto, rango, cuerpoDe(p.bloques)].filter(Boolean).join('\n')
}

function busqueda(bloques: ReadonlyArray<BloqueDeProvidencia>, v: Vista): string {
  const termino = v.buscar ?? ''
  const hallados = buscarBloques(bloques, termino, { exacto: v.exacto })
  if (!hallados.length) {
    return (
      `Ningún bloque contiene "${termino}" (todos los términos, sobre los ${bloques.length} bloques de la ` +
      'providencia). Compara palabras completas, sin tildes ni palabras vacías (exacto=true busca la frase): prueba otra forma de la palabra.'
    )
  }
  const partes = [...new Set(hallados.map((b) => b.etiqueta))]
  const aviso =
    partes.length > 1
      ? `\nATENCIÓN: los bloques salen de ${partes.length} partes de la providencia (${partes.join('; ')}). ` +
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

export function vista(c: Cargada, v: Vista): string {
  const mapa = c.tramos ?? mapaDeSecciones(c.texto, c.encabezado)
  const bloques = bloquesDe(c.texto, mapa, v.notas)
  const total = v.cabecera ? `Texto total: ${caracteres(bloques)} caracteres en ${bloques.length} bloques.` : ''
  const cuerpo = v.buscar ? busqueda(bloques, v) : v.seccion ? porSeccion(bloques, v) : pagina(bloques, v, total)
  if (v.cabecera) return [c.cabecera.join('\n'), estructura(mapa), cuerpo].join('\n')
  // Sin cabecera, la procedencia cierra en una línea: «Sentencia T-719/03 — Corte Constitucional — URL».
  const procedencia = c.cabecera.map((l) => l.replace(/^(?:Fuente|URL|Ruta):\s*/, '')).join(' — ')
  return `${cuerpo}\n${procedencia}`
}
