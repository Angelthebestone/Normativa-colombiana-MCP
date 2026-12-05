import type { NotaDeArticulo } from '../../fuentes/normas/tipos.ts'
import { mencionesDe } from '../../nucleo/citas/menciones.ts'
import { articuloPorNumero, buscarBloques, paginar, parrafos, type Bloque } from '../../nucleo/norma/documento.ts'
import { historial, type Cambio } from '../../nucleo/parse/historial.ts'
import { advertenciasVigencia } from '../../nucleo/parse/vigencia.ts'
import type { Cargada } from './cargada.ts'
import type { Seccion } from './pedido.ts'

export type Vista = {
  readonly articulos: ReadonlyArray<string>
  readonly buscar?: string | undefined
  readonly seccion?: Seccion | undefined
  readonly historialDesde?: number | undefined
  readonly desde: number
  readonly limite: number
  readonly ref: string
}

const EPIGRAFE_MAXIMO = 1500
// Por debajo de esto es la fórmula («EL CONGRESO DE COLOMBIA DECRETA»), no considerandos.
const CONSIDERANDOS_MINIMOS = 600
const ROTULOS_LISTADOS = 40

const recortar = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max)}…` : s)

function listaDeRotulos(bloques: ReadonlyArray<Bloque>): string {
  const rotulos = bloques.map((b) => b.rotulo)
  const resto = rotulos.length - ROTULOS_LISTADOS
  return `${rotulos.slice(0, ROTULOS_LISTADOS).join(', ')}${resto > 0 ? ` … y ${resto} más (último: ${rotulos.at(-1)})` : ''}`
}

function notasDe(notas: ReadonlyArray<NotaDeArticulo>, bloques: ReadonlyArray<Bloque>): string[] {
  const mostrados = new Set(bloques.map((b) => b.rotulo.toLowerCase()))
  return notas
    .filter((n) => mostrados.has(n.articulo.toLowerCase()))
    .map((n) => `Nota de la fuente, ${n.articulo}: ${n.nota}`)
}

function cuerpo(c: Cargada, bloques: ReadonlyArray<Bloque>): string {
  const texto = bloques.map((b) => b.texto).join('\n\n')
  const menciones = mencionesDe(texto, c.identidad)
  const avisos = [...advertenciasVigencia(texto), ...notasDe(c.lectura.notas ?? [], bloques)]
  return [
    ...avisos,
    '',
    texto,
    ...(menciones.length ? ['', `Este texto menciona: ${menciones.join('; ')} (léelas con norma o leer_providencia).`] : []),
  ].join('\n')
}

function pagina(c: Cargada, bloques: ReadonlyArray<Bloque>, v: Vista, extra: string): string {
  const p = paginar(bloques, v.desde, v.limite)
  if (!p.bloques.length) return `desde=${v.desde} está más allá del final: hay ${p.total} bloques (desde=0 a ${p.total - 1}).`
  const sigue =
    p.siguiente === null
      ? 'No quedan más.'
      : `Trozo siguiente: norma con ref="${v.ref}"${extra}, desde=${p.siguiente}.`
  const rango = `${p.bloques[0]!.rotulo} a ${p.bloques.at(-1)!.rotulo} (${p.bloques.length} de ${p.total} bloques)`
  return `${rango}\n${cuerpo(c, p.bloques)}\n\n${sigue}`
}

const lineaDeCambio = (x: Cambio): string =>
  `- ${x.accion.toUpperCase()}${x.norma ? ` por ${x.norma} de ${x.anio}` : ''}${x.articulo ? `, artículo ${x.articulo}` : ''}\n  Nota literal: «${x.literal}»`

// Las notas sin año no se pueden situar antes ni después de un año dado: se cuentan aparte en vez de
// descartarlas como si fueran anteriores al filtro.
function cambiosDesde(cambios: ReadonlyArray<Cambio>, donde: string, desde: number): string {
  const conAnio = cambios.filter((x) => x.anio !== '' && Number(x.anio) >= desde)
  const sinAnio = cambios.filter((x) => x.anio === '').length
  const aviso = sinAnio
    ? `\n\n${sinAnio} nota(s) no traen año y no se pueden situar: no se descartan como si fueran anteriores.`
    : ''
  if (!conAnio.length) {
    return (
      `El Gestor anota ${cambios.length} cambio(s) sobre ${donde} y ninguno es de ${desde} o después. Eso NO ` +
      `equivale a que siga intacto: el portal no siempre anota las reformas.${aviso}`
    )
  }
  return (
    `${conAnio.length} de ${cambios.length} cambio(s) anotados sobre ${donde} son de ${desde} o después, en el ` +
    `orden del documento:\n${conAnio.map(lineaDeCambio).join('\n')}${aviso}\n\n` +
    'Son las notas del propio portal, citadas tal cual; no se deduce cuál rige hoy.'
  )
}

function cambiosDe(texto: string, donde: string, desde: number | undefined): string {
  const cambios = historial(texto)
  if (!cambios.length) {
    return `Las notas del Gestor no registran cambios sobre ${donde}. Eso NO equivale a que siga intacto: el portal no siempre anota las reformas.`
  }
  if (desde !== undefined) return cambiosDesde(cambios, donde, desde)
  return (
    `${cambios.length} cambio(s) anotados sobre ${donde}, en el orden del documento:\n${cambios.map(lineaDeCambio).join('\n')}\n\n` +
    'Son las notas del propio portal, citadas tal cual; no se deduce cuál rige hoy.'
  )
}

function notasDeHistorial(c: Cargada, v: Vista): string {
  if (!v.ref.startsWith('gestor:')) return 'El historial de notas solo se lee de normas del Gestor Normativo (ref gestor:<id>).'
  if (!v.articulos.length) return cambiosDe(c.lectura.texto, 'esta norma', v.historialDesde)
  return v.articulos
    .map((numero) => {
      const bloque = articuloPorNumero(c.documento.bloques, numero)
      return bloque ? cambiosDe(bloque.texto, `el ${bloque.rotulo}`, v.historialDesde) : `No encontré el artículo ${numero}.`
    })
    .join('\n\n')
}

function articuloPedido(c: Cargada, numero: string): string {
  const bloque = articuloPorNumero(c.documento.bloques, numero)
  if (!bloque) return `No encontré el artículo ${numero}. Bloques de esta norma: ${listaDeRotulos(c.documento.bloques)}.`
  return cuerpo(c, [bloque])
}

function articulosPedidos(c: Cargada, numeros: ReadonlyArray<string>): string {
  return numeros.map((n) => articuloPedido(c, n)).join('\n\n')
}

function busqueda(c: Cargada, termino: string, v: Vista): string {
  const hallados = buscarBloques(c.documento.bloques, termino)
  if (!hallados.length) {
    return `Ningún artículo contiene "${termino}" (todos los términos, sobre ${c.documento.bloques.length} bloques). La búsqueda es literal: prueba otra forma de la palabra.`
  }
  const cabecera = `${hallados.length} bloque(s) contienen "${termino}": ${listaDeRotulos(hallados)}.`
  return `${cabecera}\n\n${pagina(c, hallados, v, `, buscar="${termino}"`)}`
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
    const bloques = parrafos(c.documento.considerandos)
    return bloques.length ? pagina(c, bloques, v, ', seccion="considerandos"') : 'No se reconocieron considerandos en esta norma.'
  }
  if (v.articulos.length) return articulosPedidos(c, v.articulos)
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
