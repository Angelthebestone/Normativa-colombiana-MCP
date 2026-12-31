import { enLineas, type PedidoLectura } from './pedido.ts'
import { pedirBytes } from '../../nucleo/http/index.ts'
import { articuloPorNumero, articulosPorNumero, type Bloque, buscarBloques, type Documento, encabezadoSuelto, numeralesQueFaltan, numeroDeRotulo, numerosEntre, parrafos, RE_TEXTO_ANTERIOR } from '../../nucleo/norma/documento.ts'
import type { Lectura } from '../../nucleo/norma/fuente.ts'
import { avisosDeJerarquia } from '../../nucleo/norma/cita_oficial.ts'
import { conParagrafos } from '../../nucleo/norma/paragrafos.ts'
import { cortarNota } from '../../nucleo/parse/avance_juridico.ts'
import { type Cambio, historial, advertenciasVigencia } from '../../nucleo/parse/vigencia.ts'
import { IMAGEN_NO_REPRODUCIDA } from '../../nucleo/parse/limpieza.ts'
import { PdfIlegibleError, PdfProtegidoError } from '../../nucleo/pdf/tipos.ts'
import { escaneoDe, type EscaneoPdf } from '../../nucleo/pdf/imagenes.ts'
import { mensajeDe } from '../../nucleo/registro.ts'
import { compactar, type Notas } from '../../nucleo/respuesta/compacta.ts'
import type { Contenido } from '../../nucleo/respuesta/contenido.ts'
import { argumentosDeReanudacion } from '../../nucleo/respuesta/lectura.ts'

const PAGINAS_POR_LLAMADA = 5

function cabecera({ totalPaginas: total, paginas }: EscaneoPdf, { desde, url, argumentos }: { readonly desde: number; readonly url: string; readonly argumentos: string }): string {
  const [primera, ultima] = [paginas[0]?.num, paginas.at(-1)?.num]
  if (!primera || !ultima) return `El documento escaneado tiene ${total} página(s): desde=${desde} está más allá del final. Usa desde=1 para empezar.`
  const enviadas = paginas.filter((p) => p.imagenes.length).length
  const cuales = primera === ultima ? `la página ${primera}` : `las páginas ${primera}–${ultima}`
  const conTexto = paginas.filter((p) => p.texto).length
  const como = !enviadas && !conTexto
    ? `Ninguna de ${cuales} se puede entregar: no hay texto ni imagen. Ábrelas en ${url}.`
    : !enviadas
      ? `Va el texto que trae ${cuales}, del OCR del portal y con posibles errores; no se envían imágenes.`
      : `Se envía${primera === ultima ? '' : 'n'} ${cuales} de ${total} como ${enviadas === 1 ? 'una imagen' : `${enviadas} imágenes`}${conTexto ? ` y ${conTexto} como texto` : ''}; la imagen la lee el modelo, este servidor no hace OCR.`
  return enLineas(
    `Documento escaneado: ${total} página(s). ${como}`,
    primera === 1 ? `URL: ${url}` : `URL de la página ${primera}: ${url}#page=${primera}`,
    'En un escaneo `desde` es la PÁGINA (desde=6 es la sexta), no el índice de un bloque.',
    ultima < total ? `Para las siguientes: norma con ${argumentos} y desde=${ultima + 1} (quedan ${total - ultima} páginas).` : 'No quedan páginas por enviar.',
  )
}

/** Las páginas de un PDF escaneado como imágenes; `fallo` si no se pudieron sacar y nada si no hay qué enviar. */
export async function leerEscaneo(url: string, argumentos: string, { desde, limite }: { readonly desde: number; readonly limite: number }): Promise<Contenido | { readonly fallo: string } | { readonly nada: true }> {
  const { status, datos } = await pedirBytes(url)
  if (status !== 200) return { fallo: `el PDF respondió ${status}` }
  let escaneo: EscaneoPdf
  try {
    escaneo = escaneoDe(datos, desde, { cuantas: PAGINAS_POR_LLAMADA, limite })
  } catch (e) {
    if (!(e instanceof PdfIlegibleError || e instanceof PdfProtegidoError)) throw e
    return { fallo: mensajeDe(e) }
  }
  const { paginas } = escaneo
  const imagenes = paginas.flatMap((p) => p.imagenes.map((i) => ({ mimeType: i.mimeType, datos: i.datos })))
  const mudas = paginas.filter((p) => !p.imagenes.length && !p.texto)
  const codecs = [...new Set(mudas.flatMap((p) => p.noSoportadas))]
  const avisos = !mudas.length
    ? []
    : [
        codecs.length
          ? `Las páginas ${mudas.map((p) => p.num).join(', ')} usan ${codecs.join(', ')}, que este servidor no decodifica: ábrelas en ${url}.`
          : `Las páginas ${mudas.map((p) => p.num).join(', ')} no traen texto ni una imagen que las cubra: ábrelas en ${url}.`,
      ]
  return { texto: [cabecera(escaneo, { desde, url, argumentos }), ...paginas.map((p) => p.texto).filter(Boolean), ...avisos].join('\n\n'), imagenes }
}

export type Vista = Omit<PedidoLectura, 'via' | 'candidatas' | 'avisos'> & { readonly ref: string }

type Norma = { readonly lectura: Lectura; readonly documento: Documento; readonly tipo?: string }

type Compacto = Bloque & { readonly ver: string; readonly original: string }

const EPIGRAFE_MAXIMO = 1500
const CONSIDERANDOS_MINIMOS = 600
const ROTULOS_LISTADOS = 40
const SUGERIDOS = 5
const REPETIDOS = 12
const MARCA_DE_ENCABEZADO =
  /^\(?\s*(?:(?:Ley|Decreto|Resoluci[oó]n|Acuerdo|Circular)\s+)?(?:Reglamentad|Modificad|Derogad|Subrogad|Adicionad|Sustituid|Compilad|Suspendid|Declarad|Corregid|Aclarad)/i

// Al seguir leyendo, del encabezado se repite solo lo que cambia si se puede citar.
const MARCA_CRITICA = /derogad|subrogad|suspendid|inexequible|nul[oa]\b/i

function textoSegunNotas(texto: string, notas: Notas): { readonly texto: string; readonly aviso: string } {
  if (notas === 'completas') return { texto, aviso: '' }
  const vigente = texto.replace(RE_TEXTO_ANTERIOR, '').trim()
  return { texto: vigente, aviso: vigente.length < texto.trim().length ? 'Hay redacción anterior: pídela con notas="completas".' : '' }
}

const compacto = ({ rotulo, texto }: Bloque, notas: Notas): Compacto => {
  const visto = textoSegunNotas(texto, notas)
  const c = compactar(visto.texto, notas)
  return { rotulo, original: texto, texto: c.texto, ver: [visto.aviso, c.ver].filter(Boolean).join('\n') }
}

// Con «ninguna» quedan solo las que dicen qué le pasó al artículo.
const NOTA_DE_VIGENCIA = /^[^:]{0,60}(?:vigencia|constitucional|jurisprudencia)/i

function notaDeCaja(nota: string, modo: Notas): string {
  if (modo === 'completas') return nota
  if (modo === 'ninguna' && !NOTA_DE_VIGENCIA.test(nota)) return ''
  const versiones = /^Legislaci[oó]n Anterior:/i.test(nota) ? (nota.match(/Texto (?:original|modificado|adicionado|sustituido|corregido)[^:;]{0,80}:/gi)?.length ?? 0) : 0
  if (versiones) return `Legislación Anterior: ${versiones} texto(s) anterior(es) del artículo, omitidos; pídelos con notas="completas" o léelos en el enlace.`
  return cortarNota(/^Legislaci[oó]n Anterior:/i.test(nota) ? nota : nota.replace(/,\s*'(?=(?:por|mediante)\s)[^']{40,}'/gi, ''))
}

// Un numeral pegado tras una nota «(Ver …) 7. Organizar…» está, aunque no abra renglón (Constitución, art. 135; medido el 2026-12-29).
export const numeralesAusentes = (texto: string): number[] => numeralesQueFaltan(texto).filter((n) => !new RegExp(`\\)[ \\t]*${n}\\.[ \\t]*(?=[A-ZÁÉÍÓÚÑ“"¿])`).test(texto))

const abreNumeral = (n: number): RegExp => new RegExp(`^\\s*${n}[a-zº°]?\\s*\\.`)

/** El texto con los numerales que le faltan, copiados del otro en su sitio y marcados; nada si alguno no se puede ubicar. */
export function conNumeralesDe(texto: string, otro: string, faltan: ReadonlyArray<number>): string | undefined {
  const lineas = texto.split('\n')
  const ajenas = otro.split('\n')
  for (const n of faltan) {
    const desde = ajenas.findIndex((l) => abreNumeral(n).test(l))
    const hasta = ajenas.findIndex((l, i) => i > desde && abreNumeral(n + 1).test(l))
    const siguiente = lineas.findIndex((l) => abreNumeral(n + 1).test(l))
    if (desde < 0 || hasta < 0 || siguiente < 0) return undefined
    // El 1 va tras la frase que abre la lista; los demás, justo antes del que les sigue.
    const apertura = lineas.findIndex((l) => /:\s*$/.test(l))
    const donde = n === 1 && apertura >= 0 && apertura < siguiente ? apertura + 1 : siguiente
    lineas.splice(donde, 0, `${ajenas.slice(desde, hasta).filter((l) => l.trim()).join('\n')} [Tomado de la Secretaría del Senado]`)
  }
  return lineas.join('\n')
}

/** Los símbolos que la fuente convirtió mal: una sigla con un 1 por I, o UTF-8 leído como Latin-1. */
function simbolosDanados(texto: string): string[] {
  const siglas = [...texto.matchAll(/\((\d)([A-Z1][A-Z]{1,3})\)/g)].filter(([, digito, resto = '']) => !(digito === '1' && resto.startsWith('I')) && texto.includes(`(${resto.replace(/1/g, 'I')})`))
  return [...new Set([...siglas, ...texto.matchAll(/\S{0,4}[ÂÃ][\u0080-¿]/g)].map((m) => m[0]))]
}

function avisosDelBloque({ rotulo, original }: Compacto, pdf: string | undefined): { numeracion?: string; imagenes?: string; simbolos?: string } {
  const faltan = numeralesAusentes(original).map((n) => `numeral ${n}`)
  const imagenes = original.split(IMAGEN_NO_REPRODUCIDA).length - 1
  const danados = simbolosDanados(original)
  return {
    numeracion: faltan.length
      ? `ATENCIÓN: en el ${rotulo} la numeración salta y falta el ${faltan.join(', ')}: no está en el texto de la fuente (puede haberse derogado u omitido al publicar). Contrástalo con el PDF oficial o con SUIN-Juriscol antes de citarlo.`
      : undefined,
    imagenes: imagenes
      ? `ATENCIÓN: el ${rotulo} contiene ${imagenes} tabla(s), fórmula(s) o gráfico(s) como imagen, que no se reproducen en texto; cada una va marcada con su enlace${pdf ? ` y el documento completo está en ${pdf}` : ''}.`
      : undefined,
    simbolos: danados.length
      ? `ATENCIÓN: en el ${rotulo}, ${danados.join(', ')} son secuencias dañadas en la fuente (un símbolo como Σ o ≤ mal convertido): no son cifras ni texto válido. Contrástalo con el PDF.`
      : undefined,
  }
}

const EXPLICACION_DE_MARCAS = [
  [/(?<!_)__(?![_\s])[^_]+__(?!_)/, 'Lo que va entre __ __ está subrayado en el portal: la nota del artículo dice qué significa.'],
  [/\^\^[^^]+\^\^/, 'Lo que va entre ^^ ^^ está en cursiva en el portal: la nota del artículo dice qué significa.'],
] as const

function cuerpo({ lectura, tipo }: Norma, bloques: ReadonlyArray<Compacto>, notas: Notas): string {
  const mostrados = new Set(bloques.map((b) => b.rotulo.toLowerCase()))
  const avisos = bloques.map((b) => avisosDelBloque(b, lectura.urlPdf))
  return enLineas(
    // Con un solo bloque el aviso dice cuál: suelto se leía como del artículo de arriba.
    ...advertenciasVigencia(bloques.map((b) => b.original).join('\n')).map((a) => (bloques.length === 1 ? `${bloques[0]!.rotulo} — ${a}` : a)),
    ...(lectura.notas ?? []).filter((n) => mostrados.has(n.articulo.toLowerCase())).map(({ articulo, nota }) => ({ articulo, nota: notaDeCaja(nota, notas) })).map(({ articulo, nota }) => nota && `Nota de la fuente, ${articulo}: ${nota}`),
    ...avisos.map((a) => a.numeracion),
    ...bloques.flatMap((b) => avisosDeJerarquia(tipo, b.original).map((a) => `${b.rotulo} — ${a}`)),
    ...avisos.map((a) => a.imagenes),
    ...avisos.map((a) => a.simbolos),
    ...EXPLICACION_DE_MARCAS.map(([marca, dicho]) => (bloques.some((b) => marca.test(b.texto)) ? dicho : '')),
    ...bloques.flatMap((b) => [b.texto, b.ver]),
  )
}

/** Los bloques desde donde se pide que caben en el límite, ya compactos; el primero va siempre, aunque lo pase. */
export function tramoVisible(bloques: ReadonlyArray<Bloque | Compacto>, { desde, limite, notas }: Pick<Vista, 'desde' | 'limite' | 'notas'>): { readonly elegidos: ReadonlyArray<Compacto>; readonly siguiente: number } {
  const elegidos: Compacto[] = []
  let i = desde
  for (let usados = 0; i < bloques.length; i++) {
    const b = bloques[i]!
    const c = 'ver' in b ? b : compacto(b, notas)
    usados += c.texto.length
    if (elegidos.length && usados > limite) break
    elegidos.push(c)
  }
  return { elegidos, siguiente: i }
}

type Recorte = { readonly bloques: ReadonlyArray<Bloque | Compacto>; readonly buscar?: string; readonly seccion?: string }

function pagina(n: Norma, v: Vista, { bloques, ...de }: Recorte): string {
  const { elegidos, siguiente: i } = tramoVisible(bloques, v)
  const total = bloques.length
  if (!elegidos.length) return `desde=${v.desde} está más allá del final: hay ${total} bloques (desde=0 a ${total - 1}).`
  const args = [`ref="${v.ref}"`, ...(de.seccion ? [`seccion="${de.seccion}"`] : []), ...argumentosDeReanudacion({ ...v, buscar: de.buscar })]
  const sigue = i < total ? `Trozo siguiente: norma con ${args.join(', ')}, desde=${i}.` : 'No quedan más.'
  return `${elegidos[0]!.rotulo} a ${elegidos.at(-1)!.rotulo} (${elegidos.length} de ${total} bloques)\n${cuerpo(n, elegidos, v.notas)}\n${sigue}`
}

function cercanos(bloques: ReadonlyArray<Bloque>, numero: string): string {
  const numeros = bloques.map((b) => numeroDeRotulo(b.rotulo))
  const salto = numeros.findIndex((n, i) => i > 0 && numerosEntre(numeros[i - 1]!, n).includes(numero))
  if (salto > 0) return `El texto pasa del artículo ${numeros[salto - 1]} al ${numeros[salto]}.`
  const partes = numero.split('.')
  for (let n = partes.length - 1; n > 0; n--) {
    const prefijo = `${partes.slice(0, n).join('.')}.`
    const vecinos = numeros.filter((x) => x.startsWith(prefijo))
    if (!vecinos.length) continue
    return `Cercanos (aproximado, por prefijo ${prefijo}*): ${vecinos.length} artículo(s): ${vecinos.slice(0, SUGERIDOS).join(', ')}${vecinos.length > SUGERIDOS ? ` … ${vecinos.at(-1)}` : ''}.`
  }
  return bloques.length ? `Esta norma tiene ${bloques.length} bloques, de «${bloques[0]!.rotulo}» a «${bloques.at(-1)!.rotulo}».` : ''
}

// Un encabezado que el segmentador no reconoció sigue en el texto: se dice dónde está antes de dar el artículo por ausente.
function articuloSinPartir({ documento }: Norma, numero: string, v: Vista): string {
  const no = `No encontré el artículo ${numero}`
  for (const b of documento.bloques) {
    const encabezado = encabezadoSuelto(b.texto, numero)
    if (!encabezado || !buscarBloques([b], encabezado, { exacto: true, leer: (x) => compacto(x, v.notas) }).length) continue
    return `${no} como artículo separado, pero «${encabezado}» aparece como encabezado dentro de «${b.rotulo}»: léelo con ref="${v.ref}", buscar="${encabezado}" y exacto=true.`
  }
  const enCabeza = encabezadoSuelto(`${documento.epigrafe}\n${documento.considerandos}`, numero)
  if (enCabeza) return `${no} como artículo separado, pero «${enCabeza}» aparece antes del articulado: léelo con ref="${v.ref}" y seccion="considerandos".`
  return `${no}, ni su encabezado en el resto del texto leído. ${cercanos(documento.bloques, numero)}`
}

function articuloPedido(n: Norma, numero: string, v: Vista): string {
  const { bloques } = n.documento
  const iguales = articulosPorNumero(bloques, numero)
  if (!iguales.length) return articuloSinPartir(n, numero, v)
  const aviso = iguales.length > 1 && `Este documento trae ${iguales.length} artículos con el número ${numero} (el de la norma y el de un código o texto que incorpora, o versiones del mismo): se entregan ${iguales.length > REPETIDOS ? `los ${REPETIDOS} primeros` : 'todos'}, en su orden.`
  return enLineas(aviso, ...iguales.slice(0, REPETIDOS).map((bloque) => textoDeArticulo(n, bloque, v)))
}

function textoDeArticulo(n: Norma, bloque: Bloque, v: Vista): string {
  const parte = conParagrafos(bloque.texto, bloque.rotulo, v.paragrafos)
  const b = compacto({ rotulo: bloque.rotulo, texto: parte.texto }, v.notas)
  const largo = b.texto.length
  return enLineas(
    parte.aviso,
    largo > v.limite && `El ${b.rotulo} mide ${largo} caracteres; supera limite_caracteres=${v.limite} y se entrega entero (un artículo no se parte).`,
    largo > 0 && cuerpo(n, [b], v.notas),
  )
}

function busqueda(n: Norma, termino: string, v: Vista): string {
  const { bloques } = n.documento
  const hallados = buscarBloques(bloques, termino, { exacto: v.exacto, leer: (b) => compacto(b, v.notas) })
  if (!hallados.length) {
    return `Ningún artículo contiene "${termino}" (todos los términos, sobre ${bloques.length} bloques). Compara palabras completas sin palabras vacías${v.exacto ? ' (frase literal con exacto)' : ''}: prueba otra forma de la palabra.`
  }
  const rotulos = hallados.map((b) => b.rotulo)
  const resto = rotulos.length - ROTULOS_LISTADOS
  const lista = `${rotulos.slice(0, ROTULOS_LISTADOS).join(', ')}${resto > 0 ? ` … y ${resto} más (último: ${rotulos.at(-1)})` : ''}`
  return `${hallados.length} bloque(s) contienen "${termino}"${v.desde ? '' : `: ${lista}`}.\n${pagina(n, v, { bloques: hallados, buscar: termino })}`
}

type Anotado = { readonly cambio: Cambio; readonly en?: string }

const anotadosDe = (texto: string, en?: string): Anotado[] => historial(texto).map((cambio) => ({ cambio, en }))

function cambiosDe(anotados: ReadonlyArray<Anotado>, { limite, historialDesde: desde }: Vista, { donde, pista }: { readonly donde: string; readonly pista: string }): string {
  const intacto = 'Eso NO equivale a que siga intacto: el portal no siempre anota las reformas.'
  if (!anotados.length) return `Las notas del Gestor no registran cambios sobre ${donde}. ${intacto}`
  const sinAnio = desde === undefined ? 0 : anotados.filter((a) => !a.cambio.anio).length
  const avisoSinAnio = sinAnio ? `\n\n${sinAnio} nota(s) no traen año y no se pueden situar: no se descartan como si fueran anteriores.` : ''
  const elegidos = desde === undefined ? anotados : anotados.filter((a) => a.cambio.anio && Number(a.cambio.anio) >= desde)
  if (!elegidos.length) return `El Gestor anota ${anotados.length} cambio(s) sobre ${donde} y ninguno es de ${desde} o después. ${intacto}${avisoSinAnio}`
  const lineas: string[] = []
  let usados = 0
  for (const { cambio: x, en } of elegidos) {
    const l = `- ${en ? `${en}: ` : ''}${x.accion.toUpperCase()}${x.norma ? ` por ${x.norma} de ${x.anio}` : ''}${x.articulo ? `, artículo ${x.articulo}` : ''}\n  Nota literal: «${x.literal}»`
    if (lineas.length && usados + l.length > limite) break
    lineas.push(l)
    usados += l.length + 1
  }
  const quedan = elegidos.length - lineas.length
  if (quedan) lineas.push(`(Se muestran ${lineas.length} de ${elegidos.length} para no pasar de limite_caracteres=${limite}; las ${quedan} restantes, con ${pista}.)`)
  const cuantos = desde === undefined ? `${anotados.length} cambio(s) anotados sobre ${donde}` : `${elegidos.length} de ${anotados.length} cambio(s) anotados sobre ${donde} son de ${desde} o después`
  return `${cuantos}, en el orden del documento:\n${lineas.join('\n')}${avisoSinAnio}\n\nSon las notas del propio portal, citadas tal cual; no se deduce cuál rige hoy.`
}

function historialDe({ documento: { epigrafe, considerandos, bloques } }: Norma, v: Vista): string {
  if (!v.ref.startsWith('gestor:')) return 'El historial de notas solo se lee de normas del Gestor Normativo (ref gestor:<id>).'
  if (!v.articulos.length) {
    const todos = [...anotadosDe(`${epigrafe}\n${considerandos}`, 'Encabezado'), ...bloques.flatMap((b) => anotadosDe(b.texto, b.rotulo))]
    return cambiosDe(todos, v, { donde: 'esta norma', pista: 'articulos=[…] o historial_desde=AAAA' })
  }
  return v.articulos
    .map((numero) => {
      const bloque = articuloPorNumero(bloques, numero)
      return bloque ? cambiosDe(anotadosDe(bloque.texto), v, { donde: `el ${bloque.rotulo}`, pista: 'historial_desde=AAAA o un limite_caracteres mayor' }) : `No encontré el artículo ${numero}.`
    })
    .join('\n\n')
}

function contenido(n: Norma, v: Vista): string {
  if (v.seccion === 'historial') return historialDe(n, v)
  if (v.seccion === 'considerandos') {
    const considerandos = parrafos(n.documento.considerandos)
    return considerandos.length ? pagina(n, v, { bloques: considerandos, seccion: v.seccion }) : 'No se reconocieron considerandos en esta norma.'
  }
  if (v.articulos.length) return v.articulos.map((a) => articuloPedido(n, a, v)).join('\n')
  return v.buscar ? busqueda(n, v.buscar, v) : pagina(n, v, { bloques: n.documento.bloques })
}

function ignorados(v: Vista): string[] {
  const deConsiderandos = v.seccion === 'considerandos'
  const sueltos = deConsiderandos || v.seccion === 'historial' || v.articulos.length > 0
  return [deConsiderandos && v.articulos.length > 0 && 'articulos', sueltos && v.buscar && 'buscar', sueltos && !deConsiderandos && v.desde > 0 && 'desde'].filter((x): x is string => Boolean(x))
}

// El PDF del Diario Oficial puede abrir con otra norma; el OCR no se repara (Ley 23 de 1981, medido el 2026-12-29).
function avisoPrimerArticulo(n: Norma, ref: string): string {
  if (!ref.startsWith('sectorial:sidn:')) return ''
  const primero = n.documento.bloques.find((b) => b.rotulo.startsWith('Artículo'))
  if (!primero) return ''
  const numero = numeroDeRotulo(primero.rotulo)
  if (numero === '1' || numero.startsWith('1.') || /^1[A-Za-z]$/.test(numero)) return ''
  return `El primer artículo reconocido es el ${numero}, no el 1: el PDF puede traer el final de otra norma o el OCR no leyó el encabezado. Contrástalo en el enlace.`
}

// El epígrafe que pasa del tope sigue en los considerandos, cortado en un renglón: nada se pierde tras un «…».
function repartido(d: Documento): Documento {
  if (d.epigrafe.length <= EPIGRAFE_MAXIMO) return d
  const antes = d.epigrafe.lastIndexOf('\n', EPIGRAFE_MAXIMO)
  const corte = antes > 0 ? antes : d.epigrafe.indexOf('\n', EPIGRAFE_MAXIMO)
  if (corte < 0) return d
  const resto = [d.epigrafe.slice(corte).trim(), d.considerandos].filter(Boolean).join('\n\n')
  return { ...d, epigrafe: d.epigrafe.slice(0, corte).trim(), considerandos: resto }
}

/** El texto de la norma que pide la vista, con los avisos que hacen falta para citarlo. */
export function vista(entera: Norma, v: Vista): string {
  const n = { ...entera, documento: repartido(entera.documento) }
  const { epigrafe, considerandos } = n.documento
  const deConsiderandos = v.seccion === 'considerandos'
  const alInicio = v.cabecera || (!v.articulos.length && !v.buscar && !v.seccion && v.desde === 0)
  const sobran = ignorados(v)
  // Los considerandos cortos se leen con la norma; los largos se anuncian.
  const largos = considerandos.length >= CONSIDERANDOS_MINIMOS
  const enLinea = alInicio && !deConsiderandos && !largos ? considerandos : ''
  const ocultos = `${alInicio ? '' : epigrafe}\n${deConsiderandos || enLinea ? '' : considerandos}`
  return enLineas(
    alInicio && compactar(epigrafe, 'completas').texto,
    enLinea && compactar(enLinea, 'completas').texto,
    alInicio && !deConsiderandos && largos && `Considerandos: ${considerandos.length} caracteres, no incluidos. Pídelos con seccion="considerandos".`,
    sobran.length > 0 && `Se ignoró ${sobran.join(' y ')}: no se combina con lo demás que pediste.`,
    avisoPrimerArticulo(n, v.ref),
    ...[...new Set(ocultos.split('\n').map((l) => l.trim()).filter((l) => MARCA_DE_ENCABEZADO.test(l) && (!v.desde || MARCA_CRITICA.test(l))))].map((m) => `Del encabezado: ${m}`),
    contenido(n, v),
  )
}
