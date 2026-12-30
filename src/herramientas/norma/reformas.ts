import { articulo, BASE_SENADO } from '../../fuentes/senado/index.ts'
import { codigoDe } from '../../nucleo/norma/codigos.ts'
import { articulosPorNumero, type Documento } from '../../nucleo/norma/documento.ts'
import type { Identidad, Lectura } from '../../nucleo/norma/fuente.ts'
import { mensajeDe } from '../../nucleo/registro.ts'
import { activa } from '../../nucleo/respuesta/alcance.ts'

type NormaDelGestor = { readonly ref: string; readonly titulo: string; readonly identidad?: Identidad; readonly lectura: Lectura; readonly documento: Documento }

const DECRETO_CON_FUERZA = /^decreto (?:ley|legislativo|con fuerza de ley)$/
// Cada artículo puede pedir una parte más de un código, a una petición por segundo.
const MAXIMO_CONTRASTADOS = 5
const AVISO = 'El texto del Gestor puede no incorporar reformas posteriores: que un artículo no traiga notas no significa que no haya cambiado.'

function llevaAvisoDeReformas({ ref, identidad: i, titulo, lectura }: NormaDelGestor): boolean {
  if (!ref.startsWith('gestor:') || !i) return false
  if (i.tipo === 'ley' || DECRETO_CON_FUERZA.test(i.tipo)) return true
  return i.tipo === 'decreto' && /[úu]nico reglamentario/i.test(`${titulo}\n${lectura.titulo}\n${lectura.texto.slice(0, 2000)}`)
}

// El Senado compila las leyes desde 1992; de las anteriores solo consta la página de los códigos.
const archivoDelSenado = (i: Identidad): string | undefined =>
  codigoDe(i.tipo, i.numero, i.anio)?.senado ?? (i.tipo === 'ley' && Number(i.anio) >= 1992 ? `ley_${i.numero.padStart(4, '0')}_${i.anio}` : undefined)

/** El Gestor sirve leyes sin reformas posteriores (Ley 100 de 1993, arts. 18 y 33 sin la 797 de 2003; medido el 2026-12-29). */
export function avisoDeReformas(n: NormaDelGestor): string {
  if (!llevaAvisoDeReformas(n) || !n.identidad) return ''
  const archivo = archivoDelSenado(n.identidad)
  return archivo ? `${AVISO} Contrástalo en la Secretaría del Senado: ${BASE_SENADO}/${archivo}.html` : AVISO
}

// «<Artículo modificado por el artículo 60 de la Ley 2197 de 2022. El nuevo texto…>», medido el 2026-12-30.
const RE_NOTA = /<[^<>]*(?:modificad|adicionad|subrogad|sustituid|derogad|corregid)[^<>]*>/gi
const RE_NORMA = /(?:art[ií]culos?\s+(\d+[A-Z]?)[^<>]{0,12}?\s+)?(?:de la|del|la|el)?\s*(Ley|Decreto(?:\s+(?:Ley|Legislativo))?|Acto Legislativo)\s+(\d+)\s+de\s+(\d{4})/g

/** Las normas que las notas del Senado dicen que tocaron el artículo y que el otro texto no nombra. */
function reformasQueFaltan(delSenado: string, delGestor: string): ReadonlyArray<string> {
  const nombra = (numero: string, anio: string): boolean => new RegExp(`\\b${numero}\\b\\D{0,12}(?:${anio}|${anio.slice(2)})\\b`).test(delGestor)
  const halladas = [...delSenado.matchAll(RE_NOTA)].flatMap(([nota]) => [...nota.matchAll(RE_NORMA)])
  return [...new Set(halladas.flatMap(([, art, tipo = '', numero = '', anio = '']) => (nombra(numero, anio) ? [] : [`${tipo} ${numero} de ${anio}${art ? ` (art. ${art})` : ''}`])))]
}

/** Qué reformas anota el Senado en los artículos pedidos y el Gestor no menciona; sin artículos o sin el Senado, el aviso general. */
export async function contrasteDeReformas(n: NormaDelGestor, articulos: ReadonlyArray<string>): Promise<string> {
  const general = avisoDeReformas(n)
  const archivo = general && n.identidad ? archivoDelSenado(n.identidad) : undefined
  if (!archivo || !articulos.length || articulos.length > MAXIMO_CONTRASTADOS || !activa('senado')) return general
  const faltan: string[] = []
  const contrastados: string[] = []
  for (const numero of articulos) {
    const propio = articulosPorNumero(n.documento.bloques, numero).map((b) => b.texto).join('\n')
    if (!propio) continue
    try {
      const r = await articulo(archivo, numero)
      if (!r.ok) continue
      contrastados.push(numero)
      const reformas = reformasQueFaltan(r.texto, propio)
      if (reformas.length) faltan.push(`- Artículo ${numero}: ${reformas.join(', ')}. ${r.url}`)
    } catch (e) {
      return `${general} (No se pudo contrastar aquí: ${mensajeDe(e)})`
    }
  }
  if (faltan.length) return [`OJO: la Secretaría del Senado anota reformas que este texto del Gestor no menciona; léelas allí antes de citarlo:`, ...faltan].join('\n')
  if (contrastados.length < articulos.length) return general
  return `Contrastado con la Secretaría del Senado: en estos artículos no anota reformas que el Gestor no mencione. No prueba vigencia: ${BASE_SENADO}/${archivo}.html`
}
