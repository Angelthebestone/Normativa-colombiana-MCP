import { articuloPorNumero, buscarBloques, numeralesQueFaltan, numeroDeRotulo, parrafos, type Bloque, type Documento } from '../../nucleo/norma/documento.ts'
import type { Lectura } from '../../nucleo/norma/fuente.ts'
import { avisosDeJerarquia } from '../../nucleo/norma/jerarquia.ts'
import { conParagrafos } from '../../nucleo/norma/paragrafos.ts'
import { cortarNota } from '../../nucleo/parse/avance_juridico.ts'
import { historial, type Cambio } from '../../nucleo/parse/historial.ts'
import { IMAGEN_NO_REPRODUCIDA } from '../../nucleo/parse/limpieza.ts'
import { advertenciasVigencia } from '../../nucleo/parse/vigencia.ts'
import { compactar, type Notas } from '../../nucleo/respuesta/compacta.ts'
import { argumentosDeReanudacion } from '../../nucleo/respuesta/lectura.ts'
import { enLineas, recortado, type PedidoLectura } from './pedido.ts'

export type Vista = Omit<PedidoLectura, 'via' | 'candidatas' | 'avisos'> & { readonly ref: string }

type Norma = { readonly lectura: Lectura; readonly documento: Documento; readonly tipo?: string }

type Compacto = Bloque & { readonly ver: string; readonly original: string }

const EPIGRAFE_MAXIMO = 1500
const CONSIDERANDOS_MINIMOS = 600
const ROTULOS_LISTADOS = 40
const SUGERIDOS = 5
const MARCA_DE_ENCABEZADO =
  /^\(?\s*(?:(?:Ley|Decreto|Resoluci[oó]n|Acuerdo|Circular)\s+)?(?:Reglamentad|Modificad|Derogad|Subrogad|Adicionad|Sustituid|Compilad|Suspendid|Declarad|Corregid|Aclarad)/i

const compacto = ({ rotulo, texto }: Bloque, notas: Notas): Compacto => ({ rotulo, original: texto, ...compactar(texto, notas) })

function notaDeCaja(nota: string, modo: Notas): string {
  if (modo === 'completas') return nota
  const versiones = /^Legislaci[oó]n Anterior:/i.test(nota) ? (nota.match(/Texto (?:original|modificado|adicionado|sustituido|corregido)[^:;]{0,80}:/gi)?.length ?? 0) : 0
  if (versiones) return `Legislación Anterior: ${versiones} texto(s) anterior(es) del artículo, omitidos; pídelos con notas="completas" o léelos en el enlace.`
  return cortarNota(/^Legislaci[oó]n Anterior:/i.test(nota) ? nota : nota.replace(/,\s*'(?=(?:por|mediante)\s)[^']{40,}'/gi, ''))
}

/** Los símbolos que la fuente convirtió mal: una sigla con un 1 por I, o UTF-8 leído como Latin-1. */
function simbolosDanados(texto: string): string[] {
  const siglas = [...texto.matchAll(/\((\d)([A-Z1][A-Z]{1,3})\)/g)].filter(([, digito, resto = '']) => !(digito === '1' && resto.startsWith('I')) && texto.includes(`(${resto.replace(/1/g, 'I')})`))
  return [...new Set([...siglas, ...texto.matchAll(/\S{0,4}[ÂÃ][\u0080-¿]/g)].map((m) => m[0]))]
}

function avisosDelBloque({ rotulo, original }: Compacto, pdf: string | undefined): { numeracion?: string; imagenes?: string; simbolos?: string } {
  const faltan = numeralesQueFaltan(original).map((n) => `numeral ${n}`)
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

function cuerpo({ lectura, tipo }: Norma, bloques: ReadonlyArray<Compacto>, notas: Notas): string {
  const mostrados = new Set(bloques.map((b) => b.rotulo.toLowerCase()))
  const avisos = bloques.map((b) => avisosDelBloque(b, lectura.urlPdf))
  return enLineas(
    ...advertenciasVigencia(bloques.map((b) => b.original).join('\n')),
    ...(lectura.notas ?? []).filter((n) => mostrados.has(n.articulo.toLowerCase())).map(({ articulo, nota }) => nota && `Nota de la fuente, ${articulo}: ${notaDeCaja(nota, notas)}`),
    ...avisos.map((a) => a.numeracion),
    ...bloques.flatMap((b) => avisosDeJerarquia(tipo, b.original).map((a) => `${b.rotulo} — ${a}`)),
    ...avisos.map((a) => a.imagenes),
    ...avisos.map((a) => a.simbolos),
    ...bloques.flatMap((b) => [b.texto, b.ver]),
  )
}

/** Los bloques desde donde se pide hasta llenar el límite; cada uno se compacta solo si se muestra. */
function pagina(n: Norma, bloques: ReadonlyArray<Bloque | Compacto>, v: Vista, de: { readonly buscar?: string; readonly seccion?: string }): string {
  const elegidos: Compacto[] = []
  let i = v.desde
  for (let usados = 0; i < bloques.length && (!elegidos.length || usados < v.limite); i++) {
    const b = bloques[i]!
    const c = 'ver' in b ? b : compacto(b, v.notas)
    elegidos.push(c)
    usados += c.texto.length
  }
  const total = bloques.length
  if (!elegidos.length) return `desde=${v.desde} está más allá del final: hay ${total} bloques (desde=0 a ${total - 1}).`
  const args = [`ref="${v.ref}"`, ...(de.seccion ? [`seccion="${de.seccion}"`] : []), ...argumentosDeReanudacion({ ...v, buscar: de.buscar })]
  const sigue = i < total ? `Trozo siguiente: norma con ${args.join(', ')}, desde=${i}.` : 'No quedan más.'
  return `${elegidos[0]!.rotulo} a ${elegidos.at(-1)!.rotulo} (${elegidos.length} de ${total} bloques)\n${cuerpo(n, elegidos, v.notas)}\n${sigue}`
}

function cercanos(bloques: ReadonlyArray<Bloque>, numero: string): string {
  const numeros = bloques.map((b) => numeroDeRotulo(b.rotulo))
  const partes = numero.split('.')
  for (let n = partes.length - 1; n > 0; n--) {
    const prefijo = `${partes.slice(0, n).join('.')}.`
    const vecinos = numeros.filter((x) => x.startsWith(prefijo))
    if (!vecinos.length) continue
    return `Cercanos (aproximado, por prefijo ${prefijo}*): ${vecinos.length} artículo(s): ${vecinos.slice(0, SUGERIDOS).join(', ')}${vecinos.length > SUGERIDOS ? ` … ${vecinos.at(-1)}` : ''}.`
  }
  return bloques.length ? `Esta norma tiene ${bloques.length} bloques, de «${bloques[0]!.rotulo}» a «${bloques.at(-1)!.rotulo}».` : ''
}

function articuloPedido(n: Norma, numero: string, v: Vista): string {
  const { bloques } = n.documento
  const bloque = articuloPorNumero(bloques, numero)
  if (!bloque) return `No encontré el artículo ${numero}. ${cercanos(bloques, numero)}`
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
  return `${hallados.length} bloque(s) contienen "${termino}": ${lista}.\n${pagina(n, hallados, v, { buscar: termino })}`
}

type Anotado = { readonly cambio: Cambio; readonly en?: string }

const anotadosDe = (texto: string, en?: string): Anotado[] => historial(texto).map((cambio) => ({ cambio, en }))

function cambiosDe(anotados: ReadonlyArray<Anotado>, { limite, historialDesde: desde }: Vista, donde: string, pista: string): string {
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
    return cambiosDe(todos, v, 'esta norma', 'articulos=[…] o historial_desde=AAAA')
  }
  return v.articulos
    .map((numero) => {
      const bloque = articuloPorNumero(bloques, numero)
      return bloque ? cambiosDe(anotadosDe(bloque.texto), v, `el ${bloque.rotulo}`, 'historial_desde=AAAA o un limite_caracteres mayor') : `No encontré el artículo ${numero}.`
    })
    .join('\n\n')
}

function contenido(n: Norma, v: Vista): string {
  if (v.seccion === 'historial') return historialDe(n, v)
  if (v.seccion === 'considerandos') {
    const considerandos = parrafos(n.documento.considerandos)
    return considerandos.length ? pagina(n, considerandos, v, { seccion: v.seccion }) : 'No se reconocieron considerandos en esta norma.'
  }
  if (v.articulos.length) return v.articulos.map((a) => articuloPedido(n, a, v)).join('\n')
  return v.buscar ? busqueda(n, v.buscar, v) : pagina(n, n.documento.bloques, v, {})
}

function ignorados(v: Vista): string[] {
  const deConsiderandos = v.seccion === 'considerandos'
  const sueltos = deConsiderandos || v.seccion === 'historial' || v.articulos.length > 0
  return [deConsiderandos && v.articulos.length > 0 && 'articulos', sueltos && v.buscar && 'buscar', sueltos && !deConsiderandos && v.desde > 0 && 'desde'].filter((x): x is string => Boolean(x))
}

/** El texto de la norma que pide la vista, con los avisos que hacen falta para citarlo. */
export function vista(n: Norma, v: Vista): string {
  const { epigrafe, considerandos } = n.documento
  const deConsiderandos = v.seccion === 'considerandos'
  const alInicio = v.cabecera || (!v.articulos.length && !v.buscar && !v.seccion && v.desde === 0)
  const sobran = ignorados(v)
  const ocultos = `${alInicio ? '' : epigrafe}\n${deConsiderandos ? '' : considerandos}`
  return enLineas(
    alInicio && compactar(recortado(epigrafe, EPIGRAFE_MAXIMO), 'completas').texto,
    alInicio && !deConsiderandos && considerandos.length >= CONSIDERANDOS_MINIMOS && `Considerandos: ${considerandos.length} caracteres, no incluidos. Pídelos con seccion="considerandos".`,
    sobran.length > 0 && `Se ignoró ${sobran.join(' y ')}: no se combina con lo demás que pediste.`,
    ...ocultos.split('\n').map((l) => l.trim()).filter((l) => MARCA_DE_ENCABEZADO.test(l)).map((m) => `Del encabezado: ${m}`),
    contenido(n, v),
  )
}
