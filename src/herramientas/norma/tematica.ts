import { tematica, type DocumentoTematico, type Tematica } from '../../fuentes/gestor/index.ts'
import { identidadDeTitulo, tipoCompatible } from '../../nucleo/norma/identidad.ts'
import type { PedidoTema, Respuesta } from './pedido.ts'

const SEPARADOR = ' › '

type Filtro = Pick<PedidoTema, 'tipo' | 'anio'>

/** Lo que se lista de la consulta temática, antes o después de filtrar y de recortar por `limite`. */
type Listado = {
  readonly normas: ReadonlyArray<DocumentoTematico>
  readonly conceptos: ReadonlyArray<DocumentoTematico>
}

const identidad = (d: { readonly titulo: string }) => identidadDeTitulo(d.titulo)

// El filtro es por el título porque la consulta temática del portal no acepta tipo ni año. Lo usan el tema
// del Gestor y la sección de Eureka: los dos listados traen el tipo y el año en el título y ninguno filtra.
export function pasaElFiltro(d: { readonly titulo: string }, f: Filtro): boolean {
  if (f.tipo === undefined && f.anio === undefined) return true
  const i = identidad(d)
  if (!i) return false
  return (f.tipo === undefined || tipoCompatible(f.tipo, i.tipo)) && (f.anio === undefined || i.anio === f.anio)
}

const plural = (n: number, uno: string, varios: string): string => `${n} ${n === 1 ? uno : varios}`

/** Cómo se describe un filtro local en la respuesta: la usan el tema del Gestor y la sección de Eureka. */
export const filtroTexto = (f: Filtro): string =>
  [f.tipo === undefined ? '' : `tipo «${f.tipo}»`, f.anio === undefined ? '' : `año «${f.anio}»`]
    .filter(Boolean)
    .join(' y ')

const total = (l: Listado): number => l.normas.length + l.conceptos.length

// Las providencias no se listan porque se leen con otra herramienta; se cuentan para que el lector sepa que
// la columna existe y dónde mirarla.
function providencias(t: Tematica): string {
  if (!t.jurisprudencia) return ''
  return (
    `La misma consulta clasifica además ${plural(t.jurisprudencia, 'providencia', 'providencias')}; ` +
    'para leerlas usa la herramienta jurisprudencia con tema.'
  )
}

const cuantosGrupos = (documentos: ReadonlyArray<DocumentoTematico>): number =>
  new Set(documentos.map((d) => `${d.tema}${SEPARADOR}${d.subtema}`)).size

const agrupar = (documentos: ReadonlyArray<DocumentoTematico>): string => {
  const porGrupo = new Map<string, string[]>()
  for (const d of documentos) {
    const titulo = `${d.tema}${SEPARADOR}${d.subtema}`
    const lineas = porGrupo.get(titulo) ?? []
    lineas.push(`- ${d.titulo}\n  ref: gestor:${d.id}\n  ${d.url}`)
    porGrupo.set(titulo, lineas)
  }
  return [...porGrupo].map(([titulo, lineas]) => `${titulo}\n${lineas.join('\n')}`).join('\n\n')
}

// `limite` es un tope del listado entero: las normas van primero y los conceptos reciben el resto.
function recortar(filtrado: Listado, limite: number): Listado {
  const normas = filtrado.normas.slice(0, limite)
  return { normas, conceptos: filtrado.conceptos.slice(0, Math.max(0, limite - normas.length)) }
}

function encabezado(p: PedidoTema, t: Tematica, filtrado: Listado): string[] {
  const lineas = [
    `El Gestor clasifica ${plural(t.normas.length, 'norma', 'normas')} y ` +
      `${plural(t.conceptos.length, 'concepto', 'conceptos')} en ` +
      `${plural(cuantosGrupos([...t.normas, ...t.conceptos]), 'tema o subtema', 'temas y subtemas')} para «${p.tema}».`,
  ]
  const otras = providencias(t)
  if (otras) lineas.push(otras)
  if (p.tipo === undefined && p.anio === undefined) return lineas
  lineas.push(
    `Se filtró en local por ${filtroTexto(p)}: quedan ` +
      `${plural(filtrado.normas.length, 'norma', 'normas')} y ${plural(filtrado.conceptos.length, 'concepto', 'conceptos')}.`,
  )
  const sinIdentidad = [...filtrado.normas, ...filtrado.conceptos].filter((d) => identidad(d) === undefined).length
  if (sinIdentidad) {
    lineas.push(
      `El filtro deja fuera ${plural(sinIdentidad, 'documento que no declara', 'documentos que no declaran')} ` +
        'tipo y año en el título.',
    )
  }
  return lineas
}

const lineaMostrados = (mostrados: number, hay: number): string =>
  mostrados === hay
    ? `Se muestran los ${hay}.`
    : `Se muestran ${mostrados} de ${hay}: sube limite para ver los ${hay - mostrados} restantes.`

const SECCIONES = [
  { rotulo: 'Normas', clave: 'normas' },
  { rotulo: 'Conceptos', clave: 'conceptos' },
] as const

// El rótulo lleva el recorte de su sección para que un tope global no esconda cuántos documentos hay.
function seccion(rotulo: string, documentos: ReadonlyArray<DocumentoTematico>, hay: number): string {
  const titulo = documentos.length === hay ? rotulo : `${rotulo} (${documentos.length} de ${hay})`
  return documentos.length
    ? `${titulo}\n\n${agrupar(documentos)}`
    : `${titulo}\n\nNinguno entra en el límite; sube limite para verlos.`
}

function secciones(mostrado: Listado, filtrado: Listado): string {
  return SECCIONES.filter(({ clave }) => filtrado[clave].length)
    .map(({ rotulo, clave }) => seccion(rotulo, mostrado[clave], filtrado[clave].length))
    .join('\n\n')
}

function sinResultados(p: PedidoTema, t: Tematica): string {
  if (t.declarados === 0) {
    return (
      `No encontré temas ni subtemas del Gestor que coincidan con «${p.tema}».\n\n` +
      'Esto no prueba que no exista: el Gestor clasifica con sus propios temas y subtemas. Prueba con una ' +
      'palabra más general, o con palabras para buscar en títulos y resúmenes.'
    )
  }
  return [
    `El Gestor encontró ${plural(t.declarados, 'tema o subtema', 'temas y subtemas')} para «${p.tema}», pero ninguno tiene normas ni conceptos.`,
    providencias(t),
    'Prueba con otro tema o usa palabras para buscar en títulos y resúmenes.',
  ]
    .filter(Boolean)
    .join('\n')
}

export async function escribirTema(p: PedidoTema): Promise<Respuesta> {
  const t = await tematica(p.tema)
  if (!t.normas.length && !t.conceptos.length) return { clase: 'lista', texto: sinResultados(p, t) }
  const filtrado: Listado = {
    normas: t.normas.filter((d) => pasaElFiltro(d, p)),
    conceptos: t.conceptos.filter((d) => pasaElFiltro(d, p)),
  }
  const lineas = encabezado(p, t, filtrado)
  if (!total(filtrado)) {
    lineas.push('Ninguna norma ni concepto de este tema entra en el filtro: quita tipo o anio para verlos todos.')
    return { clase: 'lista', texto: lineas.join('\n') }
  }
  const mostrado = recortar(filtrado, p.limite)
  lineas.push(lineaMostrados(total(mostrado), total(filtrado)))
  return { clase: 'lista', texto: `${lineas.join('\n')}\n\n${secciones(mostrado, filtrado)}` }
}
