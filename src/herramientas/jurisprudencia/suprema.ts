import * as suprema from '../../fuentes/jurisprudencia/suprema/index.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { alcance } from '../../nucleo/respuesta/alcance.ts'
import { vacio } from '../../nucleo/respuesta/vacio.ts'
import { anioDe, limiteDe, noAplica, paginaDe, palabrasDe, paramsLectura, sobrantes } from './comun.ts'
import type { Crudo } from './esquema.ts'
import type { ListaSuprema, Pedido, Respuesta } from './pedido.ts'

const SIN_SALA =
  'La Corte Suprema exige «sala» (Tutelas, Civil, Laboral o Penal): cada llamada mira UNA sala. Por ejemplo ' +
  '{corte:"suprema", palabras:"despido sin justa causa", sala:"Laboral"}.'

function lecturaDe(r: Crudo, ruta: string): Pedido {
  if (r.sala === undefined) {
    throw new ArgumentoInvalidoError(`Con corte="suprema" la lectura exige la sala, la misma con la que apareció. ${SIN_SALA}`)
  }
  const sueltos = sobrantes(r, ['corte', 'ruta', 'sala', 'seccion', 'buscar', 'desde', 'limite_caracteres', 'notas', 'cabecera', 'exacto'])
  if (sueltos.length) {
    noAplica(
      sueltos,
      'una lectura',
      'suprema',
      'Con la Suprema se lee con la ruta que devolvió una lista y su sala; sin ruta, busca con palabras o tema.',
    )
  }
  return {
    clase: 'lectura',
    via: { corte: 'suprema', ruta, sala: r.sala },
    params: paramsLectura(r, []),
  }
}

function palabrasSupremas(r: Crudo): { readonly texto: string; readonly exacto: boolean } {
  if (r.palabras !== undefined && r.tema !== undefined) {
    throw new ArgumentoInvalidoError(
      '«palabras» y «tema» listan de dos formas; la Suprema no tiene tesauro, así que usa una sola: ' +
        'palabras="despido sin justa causa".',
    )
  }
  const crudo = r.palabras ?? r.tema
  if (crudo === undefined) {
    throw new ArgumentoInvalidoError(
      'Indica qué buscar con palabras o tema y en qué sala, por ejemplo {corte:"suprema", ' +
        'palabras:"despido sin justa causa", sala:"Laboral"}.',
    )
  }
  const { texto, exacto } = palabrasDe(crudo, r.exacto, true)
  if (!texto) {
    throw new ArgumentoInvalidoError('«palabras» necesita un término; sin él la Suprema devolvería una sala entera.')
  }
  return { texto, exacto }
}

function listaDe(r: Crudo): ListaSuprema {
  if (r.desde !== undefined || r.hasta !== undefined) {
    throw new ArgumentoInvalidoError(
      'La Corte Suprema filtra por «anio», no por desde/hasta: usa anio="2019" y, para recorrer, pagina.',
    )
  }
  const sueltos = sobrantes(r, ['corte', 'palabras', 'tema', 'sala', 'anio', 'magistrado', 'exacto', 'pagina', 'limite'])
  if (sueltos.length) {
    noAplica(
      sueltos,
      'una lista',
      'suprema',
      'Busca con palabras o tema, una sala, y acota con anio, magistrado, exacto, pagina y limite; para leer una ' +
        'providencia usa su ruta y la misma sala.',
    )
  }
  if (r.sala === undefined) throw new ArgumentoInvalidoError(SIN_SALA)
  const { texto, exacto } = palabrasSupremas(r)
  return {
    corte: 'suprema',
    palabras: texto,
    sala: r.sala,
    anio: r.anio === undefined ? undefined : anioDe(r.anio, 'anio'),
    magistrado: r.magistrado,
    exacto,
    pagina: paginaDe(r.pagina),
    limite: limiteDe({
      valor: r.limite,
      defecto: 10,
      maximo: 10,
      corte: 'suprema',
      aviso: 'Su buscador entrega páginas de 10: para ver más, avanza con pagina.',
    }),
    avisos: r.tema === undefined ? [] : [`La Corte Suprema no clasifica por tema: se buscó «${texto}» como palabras.`],
  }
}

export function pedidoSuprema(r: Crudo): Pedido {
  if (r.palabras !== undefined && r.ruta !== undefined) {
    throw new ArgumentoInvalidoError(
      '«palabras» busca en la Suprema; para leer la providencia de esa ruta quita palabras y deja ruta y sala.',
    )
  }
  if (r.tema !== undefined && r.ruta !== undefined) {
    throw new ArgumentoInvalidoError(
      '«tema» lista y no se combina con la ruta de una providencia: quita tema para leerla con ruta y sala.',
    )
  }
  if (r.ruta !== undefined) return lecturaDe(r, r.ruta)
  return { clase: 'lista', ...listaDe(r) }
}

type ResultadoSuprema = Awaited<ReturnType<typeof suprema.buscar>>

async function buscarSuprema(p: ListaSuprema, desde: number): Promise<{ r: ResultadoSuprema; ampliada: boolean }> {
  const base = { texto: p.palabras, sala: p.sala, anio: p.anio, magistrado: p.magistrado, desde, limite: p.limite }
  const r = await suprema.buscar({ ...base, exacto: p.exacto })
  if (r.items.length || !p.exacto || p.palabras.trim().split(/\s+/).length <= 1) return { r, ampliada: false }
  const amplio = await suprema.buscar({ ...base, exacto: false })
  return { r: amplio, ampliada: amplio.items.length > 0 }
}

function recuentoSuprema(r: ResultadoSuprema): { recuento: string; repetidas: string } {
  const recuento = r.exacto
    ? `${r.total} providencia(s) contienen la frase exacta`
    : `~${r.total} providencia(s) con alguna de las palabras (el buscador las une con OR, así que este número ` +
      'NO mide pertinencia; repite con exacto=true para contar la frase)'
  const repetidas =
    r.brutos > r.distintas
      ? `\n\nEsta página del buscador traía ${r.brutos} entradas y solo ${r.distintas} providencia(s) distintas: ` +
        'su índice guarda una entrada por ARCHIVO (.docx y .pdf, y a veces el ponente escrito de dos formas). ' +
        'Por eso avanzar con pagina rinde menos documentos nuevos de lo que sugiere el total.'
      : ''
  return { recuento, repetidas }
}

function fichaSuprema(x: suprema.Providencia, sala: string): string {
  return (
    `- ${x.titulo} (${x.clase || 'providencia'}, registrada el ${x.fecha})\n` +
    (x.magistrado ? `  Ponente: ${x.magistrado}\n` : '') +
    (x.normasCitadas.length
      ? `  Normas citadas (léelas con norma): ${x.normasCitadas.slice(0, 8).join(' · ')}` +
        (x.normasCitadas.length > 8 ? ` … y ${x.normasCitadas.length - 8} más` : '') +
        '\n'
      : '  (no declara normas citadas)\n') +
    `  Texto completo: jurisprudencia con corte="suprema" y sala="${sala}" y ruta="${x.ruta}"`
  )
}

const avisoDeLista = (p: ListaSuprema): string => (p.avisos.length ? `${p.avisos.join('\n')}\n\n` : '')

function sinResultadosSuprema(p: ListaSuprema): Respuesta {
  return {
    clase: 'lista',
    texto:
      avisoDeLista(p) +
      vacio(
        `providencias de la sala ${p.sala} sobre "${p.palabras}"`,
        (p.exacto ? 'Se buscó la frase exacta y también, al no haber nada, uniendo las palabras con OR. ' : '') +
          'Prueba otra sala (Tutelas, Civil, Laboral, Penal), un término más general o quita el año.',
      ),
  }
}

export async function escribirListaSuprema(p: ListaSuprema): Promise<Respuesta> {
  const desde = (p.pagina - 1) * p.limite
  const { r, ampliada } = await buscarSuprema(p, desde)
  if (!r.items.length) return sinResultadosSuprema(p)
  const fin = desde + r.items.length
  const { recuento, repetidas } = recuentoSuprema(r)
  const aviso = ampliada
    ? `AVISO: la frase exacta "${p.palabras}" no aparece en ninguna providencia de esta sala. Lo que sigue es una ` +
      'búsqueda AMPLIADA, con las palabras unidas por OR, así que puede incluir providencias que solo comparten ' +
      'alguna palabra suelta. Verifica la pertinencia de cada una antes de citarla.\n\n'
    : ''
  return {
    clase: 'lista',
    texto:
      `${avisoDeLista(p)}${alcance([{ clave: 'suprema', detalle: `${r.items.length} providencia(s)` }])}\n\n` +
      `${aviso}${recuento}, sala ${p.sala}; se muestran ${desde + 1}–${fin}.${repetidas}\n\n` +
      r.items.map((x) => fichaSuprema(x, p.sala)).join('\n') +
      (fin < r.total ? `\n\nQuedan ${r.total - fin}: repite con pagina=${p.pagina + 1}.` : '') +
      '\n\nLa fecha es la de REGISTRO de la providencia en el índice, no la de la providencia: esa se lee en su ' +
      'texto. Para citar usa el título o la referencia, no esta fecha.',
  }
}
