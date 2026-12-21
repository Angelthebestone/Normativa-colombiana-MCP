import { codigoPorNombre } from '../../nucleo/norma/codigos.ts'
import type { Contenido } from '../../nucleo/respuesta/contenido.ts'
import { exigirLote, escribirLote } from '../lote.ts'
import { EJEMPLO_LOTE, schema, type Elemento, type Parametros } from './esquema.ts'
import { VIGENCIA_SIN_SUIN } from './lectura.ts'
import type { Pedido } from './pedido.ts'
import { pedidoDe, pedidoDeComparacion } from './validacion.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'
export { TITULO, DESCRIPCION, esquemaPublicado as schema } from './esquema.ts'
export { GUIA } from './guia.ts'

const MODO = { lectura: 'Lectura de una norma.', lista: 'Lista de normas.', comparacion: 'Comparación de dos artículos.' } as const
const VALEN_PARA_TODAS: ReadonlySet<string> = new Set(['limite', 'limite_caracteres', 'notas', 'cabecera', 'exacto', 'paragrafos', 'comparar'])

async function escribirUna(p: Pedido): Promise<Contenido> {
  const r: Contenido & { readonly esLista?: true } = await p.escribir()
  const clase = r.esLista ? 'lista' : p.clase
  return { texto: clase === 'lectura' && !p.cabecera ? r.texto : `${MODO[clase]}\n${r.texto}`, imagenes: r.imagenes }
}

function etiquetaDe(e: Elemento): string {
  const [tipo, numero, anio, institucion, ref] = [e.tipo, e.numero, e.anio, e.institucion, e.ref].map((v) => v?.trim() || undefined)
  const arts = e.articulos ?? []
  const articulos = arts.length > 1 ? `, arts. ${arts.slice(0, -1).join(', ')} y ${arts.at(-1)}` : arts.length ? `, art. ${arts[0]}` : ''
  const quien = tipo ? tipo.charAt(0).toUpperCase() + tipo.slice(1) : 'Norma'
  const de = institucion ? ` (${institucion})` : ''
  const nombre = (): string => {
    if (ref) return `ref "${ref}"`
    const codigo = tipo && codigoPorNombre(tipo)
    if (codigo) return codigo.nombre
    if (numero) return `${quien} ${numero}${anio ? ` de ${anio}` : ''}${de}`
    if (tipo) return anio ? `${quien} de ${anio}` : `${quien}${de}`
    return institucion ? `Normas de ${institucion}` : 'norma sin identificar'
  }
  return `${nombre()}${articulos}`
}

/** La línea de «SUIN no disponible» se dice una vez por respuesta, no una por norma del lote. */
function unaVez(texto: string, linea: string): string {
  let vista = false
  return texto.split('\n').filter((l) => l !== linea || (!vista && (vista = true))).join('\n')
}

export async function escribir(p: Parametros): Promise<Contenido> {
  const { normas, ...resto } = p
  const lote = normas && {
    que: 'normas' as const,
    elementos: normas,
    sobran: Object.entries(resto).flatMap(([k, v]) => (v === undefined || VALEN_PARA_TODAS.has(k) ? [] : [k])),
    ejemplo: EJEMPLO_LOTE,
  }
  if (lote) exigirLote(lote)
  const r = schema.parse(resto)
  if (r.comparar) return escribirUna(pedidoDeComparacion(normas ?? [], r))
  if (!lote) return escribirUna(pedidoDe(r))
  const { limite, limite_caracteres, notas, cabecera, exacto, paragrafos } = resto
  const c = await escribirLote<Elemento>({ ...lote, etiquetaDe, escribir: async (e) => escribirUna(pedidoDe(schema.parse({ ...e, limite, limite_caracteres, notas, cabecera, exacto, paragrafos }))) })
  return { ...c, texto: unaVez(c.texto, VIGENCIA_SIN_SUIN) }
}
