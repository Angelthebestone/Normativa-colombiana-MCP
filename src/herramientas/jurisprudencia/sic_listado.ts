import * as sic from '../../fuentes/jurisprudencia/sic/index.ts'
import { vacio } from '../../nucleo/respuesta/vacio.ts'
import type { ListaSic } from './pedido.ts'

// Cuatro temas bastan para reconocer el asunto: el tesauro repite categoría y descriptor y una lista larga tapa la ficha.
const TEMAS_VISIBLES = 4

const PARA_LEER =
  'Para leer una: jurisprudencia con corte="sic" e id=<la ref sin el prefijo «sic:»> o la ref entera. ' +
  'Acepta seccion, buscar, desde y limite_caracteres.'

const SIN_PRECEDENTE =
  'Que un fallo aparezca aquí NO lo convierte en precedente ni dice si su doctrina sigue vigente: eso se lee en su texto.'

function filtrosDichos(p: ListaSic): string {
  const f = p.filtros
  const dichos: string[] = []
  if (f.tipoProceso) dichos.push(`proceso «${f.tipoProceso}»`)
  if (f.tipoProvidencia) dichos.push(`providencia «${f.tipoProvidencia}»`)
  if (f.desde !== undefined || f.hasta !== undefined) dichos.push(`años ${f.desde ?? '…'}–${f.hasta ?? '…'}`)
  if (f.tema) dichos.push(`tesauro «${f.tema}»`)
  if (f.expediente) dichos.push(`expediente «${f.expediente.anio}-${f.expediente.numero}»`)
  return dichos.length ? `\nFiltros aplicados: ${dichos.join('; ')}.` : ''
}

function temasDe(p: sic.ProvidenciaSic): string {
  const dichos = p.temas.slice(0, TEMAS_VISIBLES).map(dichoDe)
  if (!dichos.length) return ''
  const resto = p.temas.length - dichos.length
  return `  Temas: ${dichos.join(' · ')}${resto > 0 ? ` · … y ${resto} más` : ''}\n`
}

const dichoDe = (t: sic.TemaSic): string =>
  t.restrictor === null ? `${t.categoria} › ${t.descriptor}` : `${t.categoria} › ${t.descriptor} › ${t.restrictor}`

const ficha = (p: sic.ProvidenciaSic): string =>
  `- ${p.tipoProvidencia} del ${p.fecha}, expediente ${p.expediente} — ${p.tipoProceso}\n` +
  temasDe(p) +
  `  Visor: ${p.url}\n  ref: sic:${p.id}`

export function sinResultados(p: ListaSic, total: number, uso: string): string {
  const f = p.filtros
  if (total > 0) {
    const limite = f.limite ?? 10
    const pagina = f.pagina ?? 1
    const paginas = Math.ceil(total / limite)
    return (
      `${uso}\n\nLa búsqueda tiene ${total} providencia(s) y ${paginas} página(s), así que la ${pagina} no existe: ` +
      `repite con pagina entre 1 y ${paginas}.`
    )
  }
  const que =
    f.expediente !== undefined
      ? `providencias de la SIC con el expediente "${f.expediente.anio}-${f.expediente.numero}"`
      : f.tema !== undefined
        ? `providencias de la SIC en el tesauro "${f.tema}"`
        : `providencias de la SIC${f.texto === undefined ? '' : ` sobre "${f.texto.trim()}"`}`
  return vacio(
    que,
    'Prueba un término más general, otro tipo de proceso o quita el rango de años: la búsqueda mira el texto ' +
      'completo y el tesauro.',
    uso,
  )
}

export function listadoSic(
  p: ListaSic,
  r: { readonly total: number; readonly items: ReadonlyArray<sic.ProvidenciaSic> },
  uso: string,
): string {
  const pagina = p.filtros.pagina ?? 1
  const limite = p.filtros.limite ?? 10
  const inicio = (pagina - 1) * limite + 1
  const fin = inicio + r.items.length - 1
  const paginas = Math.ceil(r.total / limite)
  const orden =
    p.filtros.texto === undefined && p.filtros.tema === undefined ? ' Sin texto, van de la más reciente a la más antigua.' : ''
  const sinUna = p.porExpediente
    ? `El expediente ${p.filtros.expediente?.anio}-${p.filtros.expediente?.numero} tiene ${r.total} providencia(s): ` +
      'no elijo por ti; lee la que busques con su id.'
    : ''
  const lecturaIgnorada =
    p.porExpediente && (p.seccion !== undefined || p.buscar !== undefined)
      ? 'Se ignoraron seccion/buscar/limite_caracteres: el expediente tiene varias providencias y esos campos ' +
        'necesitan el id de una.'
      : ''
  return [
    uso,
    `${r.total} providencia(s) en total; se muestran ${inicio}–${fin} (página ${pagina} de ${paginas}).` +
      `${filtrosDichos(p)}${orden}`,
    ...(sinUna ? [sinUna] : []),
    r.items.map(ficha).join('\n'),
    ...(lecturaIgnorada ? [lecturaIgnorada] : []),
    fin < r.total ? `Quedan ${r.total - fin}: repite con pagina=${pagina + 1}.` : 'No hay más páginas.',
    PARA_LEER,
    SIN_PRECEDENTE,
  ].join('\n\n')
}
