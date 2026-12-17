import * as corte from '../../fuentes/jurisprudencia/corte/index.ts'
import { rutaDeSentencia } from '../../nucleo/citas/index.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'
import { alcance } from '../../nucleo/respuesta/alcance.ts'
import { vacio } from '../../nucleo/respuesta/vacio.ts'
import { conAlternativas } from './alternativas.ts'
import { pedidoCitadaPor } from './citada_por.ts'
import {
  CAMPOS_DE_LECTURA,
  anioDe,
  limiteDe,
  noAplica,
  numeroDeSentencia,
  paginaDe,
  palabrasDe,
  paramsLectura,
  puestos,
  sobrantes,
  tiposDe,
  ventanaDeFechas,
} from './comun.ts'
import type { Crudo } from './esquema.ts'
import type { ListaConstitucional, Pedido, Respuesta, ViaLectura } from './pedido.ts'

const POR_DEFECTO: ReadonlyArray<corte.TipoProvidencia> = ['C', 'T', 'SU']
const BLOQUE = 100

type Identificada = { readonly via: ViaLectura; readonly avisos: ReadonlyArray<string> }

// La Corte Constitucional empezó a dictar sentencias en 1992 (relatoría: 1992/T-002-92.htm, la más antigua).
const PRIMER_ANIO_CORTE = 1992
const rotuloDeRuta = (ruta: string): string => ruta.split('/').at(-1)?.replace(/\.html?$/i, '') || ruta

// La ruta gana; si vienen además tipo, número o año, se dice que se ignoraron. La identidad exige los tres.
function identidadDe(r: Crudo): Identificada | undefined {
  if (r.ruta !== undefined) {
    const sobran = puestos(r, ['tipo', 'numero', 'anio'])
    return {
      via: { corte: 'constitucional', ruta: r.ruta, rotulo: rotuloDeRuta(r.ruta) },
      avisos: sobran.length ? [`Se usó ruta y se ignoró ${sobran.join(', ')}.`] : [],
    }
  }
  if (r.numero === undefined) return undefined
  if (r.tipo === undefined) {
    throw new ArgumentoInvalidoError(
      '«numero» de la Constitucional necesita «tipo»: por ejemplo tipo="C", numero="337", anio="2011" lee la C-337/11.',
    )
  }
  const tipos = tiposDe(r.tipo)
  const tipo = tipos[0]
  if (tipos.length !== 1 || tipo === undefined) {
    throw new ArgumentoInvalidoError(
      'Una lista de tipos («C,T») no identifica una sentencia: deja un solo tipo, por ejemplo tipo="C".',
    )
  }
  if (r.anio === undefined) {
    throw new ArgumentoInvalidoError(
      'Con «numero» hace falta «anio»: por ejemplo tipo="C", numero="337", anio="2011" lee la C-337/11.',
    )
  }
  const anio = anioDe(r.anio, 'anio')
  // La ruta lleva el año en dos cifras: sin este tope, 2099 leía una sentencia de 1999.
  if (Number(anio) < PRIMER_ANIO_CORTE || Number(anio) > new Date().getFullYear()) {
    throw new ArgumentoInvalidoError(
      `La Corte Constitucional publica sentencias desde ${PRIMER_ANIO_CORTE}: «anio»=${anio} está fuera de ese rango. No se consultó ningún portal.`,
    )
  }
  const numero = numeroDeSentencia(r.numero)
  const sentencia = `${tipo}-${numero}/${anio.slice(2)}`
  const ruta = rutaDeSentencia(sentencia)
  if (!ruta) throw new ArgumentoInvalidoError(`No pude formar la ruta de ${sentencia}: revisa tipo, numero y anio.`)
  return { via: { corte: 'constitucional', ruta, rotulo: sentencia, identidad: { tipo, numero, anio } }, avisos: [] }
}

function palabrasDeLista(r: Crudo): { readonly texto: string; readonly avisos: ReadonlyArray<string> } {
  if (r.palabras !== undefined && r.tema !== undefined) {
    throw new ArgumentoInvalidoError(
      '«palabras» y «tema» listan de dos formas; en la Constitucional no hay tesauro, así que usa una sola: ' +
        'palabras="teletrabajo".',
    )
  }
  const crudo = r.palabras ?? r.tema
  if (crudo === undefined) {
    throw new ArgumentoInvalidoError(
      'Indica qué listar (palabras o tema) o qué providencia leer (tipo+numero+anio o ruta), por ejemplo ' +
        '{corte:"constitucional", palabras:"teletrabajo"} o {corte:"constitucional", tipo:"C", numero:"337", anio:"2011"}.',
    )
  }
  const { texto, comillas } = palabrasDe(crudo, undefined)
  if (!texto) {
    throw new ArgumentoInvalidoError(
      '«palabras» necesita un término: por ejemplo palabras="teletrabajo"; sin él la relatoría devolvería todo.',
    )
  }
  const avisos = [
    ...(r.tema === undefined ? [] : [`La Corte Constitucional no clasifica por tema: se buscó «${texto}» como palabras.`]),
    ...(comillas
      ? ['La relatoría de la Corte no tiene modo de frase exacta: se buscaron las palabras con su tolerancia (slop=1).']
      : []),
  ]
  return { texto, avisos }
}

function listaDe(r: Crudo): ListaConstitucional {
  if (r.anio !== undefined) {
    throw new ArgumentoInvalidoError(
      '«anio» sin «numero» no identifica ni filtra en la Constitucional: para un año usa desde y hasta con ' +
        'fecha completa (2011-01-01 y 2011-12-31); para leer, agrega tipo y numero.',
    )
  }
  const sueltos = sobrantes(r, ['corte', 'tipo', 'palabras', 'tema', 'desde', 'hasta', 'pagina', 'limite'])
  if (sueltos.length) {
    noAplica(
      sueltos,
      'una lista',
      'constitucional',
      'Para leer una providencia identifícala con tipo+numero+anio o con su ruta; para buscar dentro, usa buscar o ' +
        'seccion con esa identificación.',
    )
  }
  const { texto, avisos } = palabrasDeLista(r)
  return {
    corte: 'constitucional',
    palabras: texto,
    tipos: r.tipo === undefined ? [...POR_DEFECTO] : tiposDe(r.tipo),
    ...ventanaDeFechas(r.desde, r.hasta),
    pagina: paginaDe(r.pagina),
    limite: limiteDe({
      valor: r.limite,
      defecto: 10,
      maximo: 100,
      corte: 'constitucional',
      aviso: 'La relatoría pagina en bloques de 100: usa pagina para recorrer más.',
    }),
    avisos,
  }
}

export function pedidoConstitucional(r: Crudo): Pedido {
  if (r.seccion === 'citada_por') return pedidoCitadaPor(r)
  const identificada = r.numero !== undefined || r.ruta !== undefined
  if (r.palabras !== undefined && identificada) {
    throw new ArgumentoInvalidoError(
      '«palabras» lista por texto; para buscar dentro de esta providencia usa buscar. Quita la identificación ' +
        'para listar, por ejemplo palabras="teletrabajo".',
    )
  }
  if (r.tema !== undefined && identificada) {
    throw new ArgumentoInvalidoError(
      '«tema» lista por texto y no se combina con la identificación de una providencia. Quita tipo, numero, ' +
        'anio y ruta para listar.',
    )
  }
  const via = identidadDe(r)
  if (via) {
    const sueltos = sobrantes(r, ['corte', 'tipo', 'numero', 'anio', 'ruta', ...CAMPOS_DE_LECTURA])
    if (sueltos.length) {
      noAplica(
        sueltos,
        'una lectura',
        'constitucional',
        'Para listar usa palabras o tema (y pagina para recorrer); dentro de la providencia solo van seccion, ' +
          'buscar, desde y limite_caracteres.',
      )
    }
    return { clase: 'lectura', via: via.via, params: paramsLectura(r, via.avisos) }
  }
  return { clase: 'lista', ...listaDe(r) }
}

const caracteres = (texto: string, maximo: number): string => (texto.length > maximo ? `${texto.slice(0, maximo)}…` : texto)

function avisoDePagina(p: ListaConstitucional, total: number): string {
  if (p.pagina <= 1) return ''
  const primera = (p.pagina - 1) * BLOQUE + 1
  const perdida =
    'La relatoría pagina en bloques de 100 y cada salto puede perder el documento que queda en el índice 100 ' +
    '(medido el 2026-12-04: «aborto» tenía 664 providencias y solo 663 se alcanzan).'
  const recorte =
    ` Esta página empieza en el índice ${primera} y trae hasta ${BLOQUE}: limite recorta lo que se muestra, ` +
    'así que para recorrerla entera usa limite=100.'
  const siguiente = p.pagina * BLOQUE < total ? ` Hay más: repite con pagina=${p.pagina + 1}.` : ''
  return `\n\n${perdida}${recorte}${siguiente}`
}

function ficha(p: corte.Providencia, menciona: boolean): string {
  const sintesis = p.sintesis ? `  Síntesis: ${caracteres(p.sintesis, 300)}\n` : ''
  return (
    `- ${p.sentencia} (${p.tipo}, ${p.fecha})${menciona ? '' : ' ⚠ no menciona el término'}\n  ${p.tema || '(sin tema)'}\n` +
    sintesis +
    `  ruta: ${p.ruta}\n  ${p.url}`
  )
}

function avisoDeAlternativa(
  p: ListaConstitucional,
  variantesUsadas: ReadonlyArray<string>,
  r: { readonly nucleos?: ReadonlyArray<string>; readonly enTodos?: number } | undefined,
): string {
  if (variantesUsadas.length) {
    return (
      `La búsqueda exacta de "${p.palabras}" no rindió resultados; se usó «${variantesUsadas[0]}». ` +
      'Verifica que sea lo que buscabas.\n\n'
    )
  }
  const nucleos = r?.nucleos ?? []
  if (!nucleos.length) return ''
  const todas = nucleos.length > 1 ? 'todas esas búsquedas' : 'esa búsqueda'
  return (
    `La relatoría no indexa la frase completa; se combinaron ${nucleos.map((n) => `«${n}»`).join(', ')} ` +
    `(de la más rara a la más común): ${r?.enTodos ?? 0} de las providencias traídas aparecen en ${todas} y van ` +
    'primero. La cobertura es amplia: verifica que sea lo que buscabas.\n\n'
  )
}

const avisoDeLista = (p: ListaConstitucional): string => (p.avisos.length ? `${p.avisos.join('\n')}\n\n` : '')

// Con tipo, «total» cuenta providencias de cualquier tipo: que el bloque no traiga del tipo no es que no existan (tesoro quimbaya, tipo C, 2026-12-16).
function ningunaDelTipo(p: ListaConstitucional, total: number, d: { readonly revisadas: number }): Respuesta {
  const bloques = Math.max(1, Math.ceil(total / BLOQUE))
  const siguiente = p.pagina < bloques ? ` Pide pagina=${p.pagina + 1} (hay ${bloques} bloques) o quita el tipo.` : ' Quita el tipo para verlas.'
  return {
    clase: 'lista',
    texto:
      `${avisoDeLista(p)}${alcance([{ clave: 'corte', detalle: '0 providencias del tipo' }])}\n\n` +
      `${total} providencia(s) de cualquier tipo coinciden con "${p.palabras}"; de ${d.revisadas} revisada(s) en este bloque` +
      `${p.pagina > 1 ? ` (página ${p.pagina})` : ''}, ninguna es ${p.tipos.join(', ')}.${siguiente}`,
  }
}

function sinResultadosConstitucional(p: ListaConstitucional, total: number, delTipo?: { readonly revisadas: number }): Respuesta {
  if (delTipo && total > 0) return ningunaDelTipo(p, total, delTipo)
  const paginaFuera =
    p.pagina > 1
      ? ` La relatoría tiene ${total} providencia(s): la página ${p.pagina} (bloques de 100) no trae ninguna; ` +
        `pide una entre 1 y ${Math.max(1, Math.ceil(total / BLOQUE))}.`
      : ''
  return {
    clase: 'lista',
    texto:
      avisoDeLista(p) +
      vacio(
        `providencias sobre "${p.palabras}"`,
        `Prueba un término más general o revisa el rango de fechas.${paginaFuera}`,
        alcance([{ clave: 'corte', detalle: '0 providencias' }]),
      ),
  }
}

function avisoDeMenciones(p: ListaConstitucional, nucleo: string | undefined, flojas: ReadonlyArray<string>): string {
  if (!flojas.length) return ''
  const soloAutos = p.tipos.length === 1 && p.tipos[0] === 'A'
  return (
    `\n\nAtención: ${flojas.join(', ')} ${flojas.length === 1 ? 'no menciona' : 'no mencionan'} ` +
    `"${nucleo ?? p.palabras}" en su tema ni en su síntesis. ` +
    'El buscador de la relatoría indexa el texto completo, así que devuelve providencias donde el término ' +
    'aparece de pasada. Prueba un término más específico' +
    `${soloAutos ? ', o sin restringir a autos, que suelen ser de trámite' : ''}.`
  )
}

// La relatoría no filtra por tipo: el total es de todos los tipos y el filtro se hizo sobre un bloque.
const conteoDelTipo = (d: { revisadas: number; halladas: number } | undefined, tipos: ReadonlyArray<string>): string =>
  d ? `de las ${d.revisadas} de este bloque, ${d.halladas} son ${tipos.join(', ')}${tipos.includes('A') ? '' : ' (sin autos)'}; ` : ''

export async function escribirListaConstitucional(p: ListaConstitucional): Promise<Respuesta> {
  const { items, variantesUsadas, resultado } = await conAlternativas(
    (t) =>
      corte.buscar({
        termino: t,
        desde: p.desde,
        hasta: p.hasta,
        tipos: [...p.tipos],
        limite: p.limite,
        pagina: p.pagina,
      }),
    p.palabras,
    // Al paginar no se reintenta con variantes: una página vacía más allá del final es un vacío legítimo.
    p.pagina > 1 ? 0 : 1,
    (r) => r.items,
  )
  const total = resultado?.total ?? items.length
  const nucleo = resultado?.nucleos?.[0]
  if (!items.length) return sinResultadosConstitucional(p, total, resultado?.delTipo)
  const aguja = sinTildes(nucleo ?? p.palabras).toLowerCase()
  const menciona = (x: corte.Providencia) => sinTildes(`${x.tema} ${x.sintesis} ${x.sentencia}`).toLowerCase().includes(aguja)
  const flojas = items.filter((x) => !menciona(x)).map((x) => x.sentencia)
  return {
    clase: 'lista',
    texto:
      `${avisoDeLista(p)}${alcance([{ clave: 'corte', detalle: `${items.length} providencia(s)` }])}\n\n` +
      `${avisoDeAlternativa(p, variantesUsadas, resultado)}${total} providencia(s) ${resultado?.delTipo ? 'de cualquier tipo ' : ''}coinciden` +
      `${p.pagina > 1 ? ` (página ${p.pagina})` : ''}; ${conteoDelTipo(resultado?.delTipo, p.tipos)}se muestran ${items.length}.\n\n` +
      `${items.map((x) => ficha(x, menciona(x))).join('\n')}${avisoDeMenciones(p, nucleo, flojas)}` +
      `${avisoDePagina(p, total)}\n\n` +
      'Para el texto completo usa jurisprudencia con corte="constitucional" y esa ruta.',
  }
}
