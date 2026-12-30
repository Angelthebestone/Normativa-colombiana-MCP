import * as corte from '../../fuentes/jurisprudencia/corte/index.ts'
import type { Crudo, Pedido } from './pedido.ts'
import { Memoria } from '../../nucleo/cache/memoria.ts'
import { type Bloque, buscarBloques, paginar, parrafos } from '../../nucleo/norma/documento.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { type ClaveTramo, mapaDeSecciones, type OpcionesDeMapa, type Tramo, ENCABEZADO_PROVIDENCIA } from '../../nucleo/parse/secciones.ts'
import { compactar, type Notas, notasDe } from '../../nucleo/respuesta/compacta.ts'
import { argumentosDeReanudacion, avisoExactoSinBuscar, CARACTERES_POR_DEFECTO } from '../../nucleo/respuesta/lectura.ts'

export function tiposDe(valor: string): corte.TipoProvidencia[] {
  const partes = valor.split(/[,\s]+/).filter(Boolean)
  exigir(partes.length, '«tipo» necesita al menos un tipo de la Constitucional: C, T, SU o A (o tutela, constitucionalidad, unificacion, auto).')
  const tipos = partes.map((parte) => {
    const tipo = corte.tipoDe(parte)
    exigir(tipo, `«tipo» no reconoce «${parte}». En la Constitucional usa C, T, SU o A, o sus nombres (tutela, constitucionalidad, unificacion, auto).`)
    return tipo
  })
  return [...new Set(tipos)]
}

export function numeroDeSentencia(valor: string): string {
  const numero = valor.trim()
  exigir(/^\d{1,4}$/.test(numero), `«numero» de una sentencia es solo el número («337», «099»): recibí «${valor}». La cita completa se pide con tipo, numero y anio: tipo="C", numero="337", anio="2011".`)
  return String(Number(numero)).padStart(3, '0')
}

export type Cargada = { readonly cabecera: ReadonlyArray<string>; readonly texto: string; readonly tramos: ReadonlyArray<Tramo> }

/** De dónde sale una providencia: los argumentos que la identifican y cómo traerla. Un texto es la respuesta cuando no hay nada que leer. */
export type Destino = { readonly args: string; cargar(): Promise<Cargada | string | NoHallada> }

type NoHallada = { readonly noHallada: string }

export const noHallada = (motivo: string): NoHallada => ({ noHallada: motivo })

type ParteDeProvidencia = Bloque & { readonly seccion: ClaveTramo; readonly etiqueta: string; readonly ver: string; readonly orden: number }

const MAXIMO_BLOQUE = 2_000
const TRAMOS_EN_ESTRUCTURA = 10

const VOTOS: ReadonlySet<ClaveTramo> = new Set(['salvamentos', 'aclaraciones'])
const AVISO_DE_VOTO = '\nATENCIÓN: es un voto particular, no la doctrina de la Sala: esa está en las consideraciones de la mayoría.'
const AVISO_TRAS_FIRMAS = '\nATENCIÓN: va después de las firmas, no es parte del resuelve: puede traer anexos o votos particulares.'


export const cargada = (cabecera: ReadonlyArray<string>, texto: string, opciones: OpcionesDeMapa = {}): Cargada =>
  ({ cabecera, texto, tramos: mapaDeSecciones(texto, { encabezado: ENCABEZADO_PROVIDENCIA, ...opciones }) })

function partirLargo(texto: string): string[] {
  const partes: string[] = []
  for (let inicio = 0; inicio < texto.length; ) {
    let fin = Math.min(inicio + MAXIMO_BLOQUE, texto.length)
    if (fin < texto.length) {
      const [renglon, punto] = [texto.lastIndexOf('\n', fin), texto.lastIndexOf('. ', fin) + 1]
      const mitad = inicio + MAXIMO_BLOQUE / 2
      if (renglon > mitad) fin = renglon
      else if (punto - 1 > mitad) fin = punto
    }
    partes.push(texto.slice(inicio, fin).trim())
    inicio = fin
  }
  return partes.filter(Boolean)
}

function bloquesDe({ texto, tramos }: Cargada, notas: Notas): ParteDeProvidencia[] {
  let [numero, orden] = [0, 0]
  return tramos.flatMap((tramo) =>
    parrafos(texto.slice(tramo.desde, tramo.hasta)).flatMap((parrafo) => {
      const { texto: compacto, ver } = compactar(parrafo.texto, notas)
      const partes = partirLargo(compacto)
      const rotulo = `Párrafo ${++numero}`
      return partes.map((cuerpo, i) => ({
        orden: orden++,
        rotulo: partes.length > 1 ? `${rotulo} (parte ${i + 1} de ${partes.length})` : rotulo,
        texto: cuerpo,
        seccion: tramo.clave,
        etiqueta: tramo.etiqueta,
        ver: i === partes.length - 1 ? ver : '',
      }))
    }),
  )
}

const guardadas = new Memoria<Cargada>({ entradas: 8 })
const troceadas = new WeakMap<Cargada, Map<Notas, ReadonlyArray<ParteDeProvidencia>>>()

function bloquesGuardados(c: Cargada, notas: Notas): ReadonlyArray<ParteDeProvidencia> {
  const porNotas = troceadas.get(c) ?? new Map<Notas, ReadonlyArray<ParteDeProvidencia>>()
  troceadas.set(c, porNotas)
  const bloques = porNotas.get(notas) ?? bloquesDe(c, notas)
  porNotas.set(notas, bloques)
  return bloques
}

const caracteres = (bloques: ReadonlyArray<Bloque>): number => bloques.reduce((n, b) => n + b.texto.length, 0)

const listaDePartes = (bloques: ReadonlyArray<ParteDeProvidencia>, campo: 'etiqueta' | 'seccion'): string[] => [...new Set(bloques.map((b) => b[campo]))]

function estructura(tramos: ReadonlyArray<Tramo>): string {
  const resto = tramos.length - TRAMOS_EN_ESTRUCTURA
  const dichos = tramos.slice(0, TRAMOS_EN_ESTRUCTURA).map((t) => `${t.etiqueta} (${t.hasta - t.desde} car.)`)
  return `Estructura: ${dichos.join(' · ')}${resto > 0 ? ` · … y ${resto} parte(s) más` : ''}`
}

type Vista = { readonly args: string; readonly seccion?: ClaveTramo; readonly buscar?: string; readonly desde: number; readonly limite: number; readonly notas: Notas; readonly cabecera: boolean; readonly exacto: boolean }

/** Los bloques que pide la vista y la línea que los presenta; solo texto si no hay ninguno. */
function eleccion(bloques: ReadonlyArray<ParteDeProvidencia>, v: Vista): { readonly bloques: ReadonlyArray<ParteDeProvidencia>; readonly contexto: string } | string {
  if (v.buscar) {
    const hallados = buscarBloques(bloques, v.buscar, { exacto: v.exacto, leer: (b) => b })
    if (!hallados.length) {
      return `Ningún bloque contiene "${v.buscar}" (todos los términos, sobre los ${bloques.length} bloques de la providencia). Compara palabras completas, sin tildes ni palabras vacías (exacto=true busca la frase): prueba otra forma de la palabra.`
    }
    const partes = listaDePartes(hallados, 'etiqueta')
    const aviso = `\nATENCIÓN: los bloques salen de ${partes.length} partes de la providencia (${partes.join('; ')}). Cada uno va bajo el rótulo de la suya: solo las consideraciones de la mayoría son doctrina de la Sala.`
    return { bloques: hallados, contexto: `${hallados.length} de los ${bloques.length} bloques contienen "${v.buscar}".${partes.length > 1 ? aviso : ''}` }
  }
  if (v.seccion) {
    const suyos = bloques.filter((b) => b.seccion === v.seccion)
    if (!suyos.length) return `No encontré la sección "${v.seccion}". Esta providencia trae: ${listaDePartes(bloques, 'seccion').join(', ')}.`
    return { bloques: suyos, contexto: `Sección "${v.seccion}": ${suyos.length} bloques, ${caracteres(suyos)} caracteres de los ${caracteres(bloques)} de la providencia.${VOTOS.has(v.seccion) ? AVISO_DE_VOTO : v.seccion === 'anexos' ? AVISO_TRAS_FIRMAS : ''}` }
  }
  return { bloques, contexto: v.cabecera ? `Texto total: ${caracteres(bloques)} caracteres en ${bloques.length} bloques.` : '' }
}

function pagina(bloques: ReadonlyArray<ParteDeProvidencia>, contexto: string, v: Vista): string {
  const p = paginar(bloques, v.desde, v.limite)
  const [primero, ultimo] = [p.bloques[0], p.bloques.at(-1)]
  if (!primero || !ultimo) return `${contexto}\ndesde=${v.desde} está más allá del final: hay ${p.total} bloques, de 0 a ${p.total - 1}.`
  const args = [v.args, ...(v.seccion && !v.buscar ? [`seccion="${v.seccion}"`] : []), ...argumentosDeReanudacion(v)]
  const sigue = p.siguiente === null ? 'no quedan más.' : `quedan ${caracteres(bloques.slice(p.siguiente))}. Trozo siguiente: jurisprudencia con ${args.join(', ')}, desde=${p.siguiente}.`
  const rango = `Bloques ${v.desde} a ${v.desde + p.bloques.length - 1} de ${p.total}; ${primero.rotulo} a ${ultimo.rotulo}: ${caracteres(p.bloques)} caracteres; ${sigue}`
  const cuerpo = p.bloques.flatMap((b, i) => {
    const previo = p.bloques[i - 1]
    // Los bloques que halla «buscar» no son seguidos: se marca lo que falta entre ellos.
    const separador = b.etiqueta !== previo?.etiqueta ? `--- ${b.etiqueta} ---` : b.orden === previo.orden + 1 ? '' : '[…]'
    return [separador, b.texto, b.ver]
  })
  return [contexto, rango, ...cuerpo].filter(Boolean).join('\n')
}

function vista(c: Cargada, v: Vista): string {
  const e = eleccion(bloquesGuardados(c, v.notas), v)
  const cuerpo = typeof e === 'string' ? e : pagina(e.bloques, e.contexto, v)
  if (v.cabecera) return [...c.cabecera, estructura(c.tramos), cuerpo].join('\n')
  return `${cuerpo}\n${c.cabecera.map((l) => l.replace(/^(?:Fuente|URL|Ruta):\s*/, '')).join(' — ')}`
}

/** Un pedido de lectura: valida los campos que acotan el texto y deja la descarga para cuando se escriba. */
export function lectura(r: Crudo, destino: Destino, avisos: ReadonlyArray<string> = []): Pedido {
  exigir(r.hasta === undefined, '«hasta» acota por fecha una lista; una lectura avanza con «desde» (el índice del bloque) y «limite_caracteres».')
  exigir(r.limite === undefined, '«limite» cuenta resultados de una lista; en una lectura el tamaño se pide con «limite_caracteres».')
  exigir(r.pagina === undefined, '«pagina» recorre una lista de resultados; para avanzar una lectura usa «desde» (el índice del bloque).')
  exigir(r.seccion !== 'citada_por', '«seccion»="citada_por" lista providencias y no lee texto: úsala sin buscar ni desde, con tipo, numero y anio de la sentencia.')
  const { seccion, buscar } = r
  const desde = (r.desde ?? '0').trim()
  exigir(
    /^\d+$/.test(desde) && Number.isSafeInteger(Number(desde)),
    `«desde» en una lectura es el índice del bloque donde empezar, un entero desde 0; lo da la respuesta anterior. Recibí «${r.desde}».`,
  )
  const dichos = [
    ...avisos,
    ...(seccion && buscar ? [`Se ignoró seccion="${seccion}": buscar recorre la providencia entera y cada bloque va rotulado con su parte.`] : []),
    ...avisoExactoSinBuscar(r.exacto, buscar),
  ]
  const v = { args: destino.args, seccion, buscar, desde: Number(desde), limite: r.limite_caracteres ?? CARACTERES_POR_DEFECTO, notas: notasDe(r.notas), cabecera: r.cabecera ?? false, exacto: r.exacto ?? false }
  return {
    clase: 'lectura',
    cabecera: v.cabecera,
    async escribir() {
      const c = guardadas.obtener(destino.args) ?? (await destino.cargar())
      if (typeof c === 'string') return c
      if ('noHallada' in c) return c.noHallada
      guardadas.poner(destino.args, c)
      return `${dichos.length ? `${dichos.join(' ')}\n` : ''}${vista(c, v)}`
    },
  }
}
