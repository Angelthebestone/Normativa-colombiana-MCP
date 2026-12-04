import { tematica, type DocumentoTematico, type Tematica } from '../../fuentes/gestor/index.ts'
import { identidadDeTitulo, tipoCompatible } from '../../nucleo/norma/identidad.ts'
import type { PedidoTema, Respuesta } from './pedido.ts'

const SEPARADOR = ' › '

type Filtro = Pick<PedidoTema, 'tipo' | 'anio'>

const identidad = (d: DocumentoTematico) => identidadDeTitulo(d.titulo)

// El filtro es por el título porque la consulta temática del portal no acepta tipo ni año.
function pasaElFiltro(d: DocumentoTematico, f: Filtro): boolean {
  if (f.tipo === undefined && f.anio === undefined) return true
  const i = identidad(d)
  if (!i) return false
  return (f.tipo === undefined || tipoCompatible(f.tipo, i.tipo)) && (f.anio === undefined || i.anio === f.anio)
}

const plural = (n: number, uno: string, varios: string): string => `${n} ${n === 1 ? uno : varios}`

const filtroTexto = (f: Filtro): string =>
  [f.tipo === undefined ? '' : `tipo «${f.tipo}»`, f.anio === undefined ? '' : `año «${f.anio}»`]
    .filter(Boolean)
    .join(' y ')

// Las columnas que no son normas se cuentan para que el lector sepa que existen, pero no se listan.
const otrosDocumentos = (t: Tematica): string =>
  [
    t.jurisprudencia ? plural(t.jurisprudencia, 'providencia', 'providencias') : '',
    t.conceptos ? plural(t.conceptos, 'concepto', 'conceptos') : '',
  ]
    .filter(Boolean)
    .join(' y ')

const cuantosGrupos = (documentos: ReadonlyArray<DocumentoTematico>): number =>
  new Set(documentos.map((d) => `${d.tema}${SEPARADOR}${d.subtema}`)).size

function agrupar(documentos: ReadonlyArray<DocumentoTematico>): string {
  const grupos = new Map<string, string[]>()
  for (const d of documentos) {
    const titulo = `${d.tema}${SEPARADOR}${d.subtema}`
    const lineas = grupos.get(titulo) ?? []
    lineas.push(`- ${d.titulo}\n  ref: gestor:${d.id}\n  ${d.url}`)
    grupos.set(titulo, lineas)
  }
  return [...grupos].map(([titulo, lineas]) => `${titulo}\n${lineas.join('\n')}`).join('\n\n')
}

function encabezado(p: PedidoTema, t: Tematica, filtrados: number): string[] {
  const lineas = [
    `El Gestor clasifica ${plural(t.normas.length, 'norma', 'normas')} en ` +
      `${plural(cuantosGrupos(t.normas), 'tema o subtema', 'temas y subtemas')} para «${p.tema}».`,
  ]
  const otros = otrosDocumentos(t)
  if (otros) lineas.push(`La misma consulta clasifica además ${otros}; aquí solo se listan las normas.`)
  if (p.tipo === undefined && p.anio === undefined) return lineas
  lineas.push(`Se filtró en local por ${filtroTexto(p)}: quedan ${filtrados}.`)
  const sinIdentidad = t.normas.filter((d) => identidad(d) === undefined).length
  if (sinIdentidad) {
    lineas.push(
      `El filtro deja fuera ${plural(sinIdentidad, 'norma que no declara', 'normas que no declaran')} tipo y ` +
        'año en el título.',
    )
  }
  return lineas
}

function sinResultados(p: PedidoTema, t: Tematica): string {
  if (t.declarados === 0) {
    return (
      `No encontré temas ni subtemas del Gestor que coincidan con «${p.tema}».\n\n` +
      'Esto no prueba que no exista: el Gestor clasifica con sus propios temas y subtemas. Prueba con una ' +
      'palabra más general, o con palabras para buscar en títulos y resúmenes.'
    )
  }
  const otros = otrosDocumentos(t)
  return [
    `El Gestor encontró ${plural(t.declarados, 'tema o subtema', 'temas y subtemas')} para «${p.tema}», pero ninguno tiene normas.`,
    otros ? `La misma consulta clasifica ${otros}.` : '',
    'Prueba con otro tema o usa palabras para buscar en títulos y resúmenes.',
  ]
    .filter(Boolean)
    .join('\n')
}

export async function escribirTema(p: PedidoTema): Promise<Respuesta> {
  const t = await tematica(p.tema)
  if (!t.normas.length) return { clase: 'lista', texto: sinResultados(p, t) }
  const filtrados = t.normas.filter((d) => pasaElFiltro(d, p))
  const mostrados = filtrados.slice(0, p.limite)
  const lineas = encabezado(p, t, filtrados.length)
  if (!filtrados.length) {
    lineas.push('Ninguna norma de este tema entra en el filtro: quita tipo o anio para verlas todas.')
    return { clase: 'lista', texto: lineas.join('\n') }
  }
  lineas.push(
    filtrados.length > mostrados.length
      ? `Se muestran ${mostrados.length} de ${filtrados.length}: sube limite para ver las ${filtrados.length - mostrados.length} restantes.`
      : `Se muestran las ${mostrados.length}.`,
  )
  return { clase: 'lista', texto: `${lineas.join('\n')}\n\n${agrupar(mostrados)}` }
}
