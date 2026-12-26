import { articuloPorNumero } from '../../nucleo/norma/documento.ts'
import { diferenciaDeTextos } from '../../nucleo/norma/diferencia.ts'
import { compactar } from '../../nucleo/respuesta/compacta.ts'
import { destinoDe } from './lectura.ts'
import type { PedidoLectura } from './pedido.ts'

type Lado = { readonly dicho: string; readonly texto?: string }

const ROTULO_DE_CAMBIO = { cambiado: 'CAMBIADO', soloEnA: 'SOLO EN A', soloEnB: 'SOLO EN B' } as const
const AVISO = 'Diferencia literal de texto, por párrafo y por palabra: [-sale-] {+entra+}. No interpreta el sentido ni dice cuál de las dos normas prima ni cuál rige.'
const NOTA_DE_EDITOR = [
  /^nota\b/i,
  /^(?:jurisprudencia\s+)?vigencia$|^notas?\s+(?:de\s+vigencia|del\s+editor)$|^concordancias$|^legislaci[oó]n\s+anterior$/i,
  /^(?:art[ií]culo|inciso|numeral|par[aá]grafo|literal|aparte)s?\b.{0,40}\b(?:declarad|modificad|adicionad|derogad|subrogad|sustituid)[oa]s?\b/i,
  /^(?:sentencia\s+)?(?:SU|[CT])[-.]?\s?\d+\s+de\s+\d{4}\.?$/i,
]

async function ladoDe(p: PedidoLectura): Promise<Lado> {
  // El Senado se lee por artículo y no se compara: de esos códigos se busca la norma que los contiene.
  const { via } = p
  const destino = await destinoDe('consulta' in via && via.codigo ? { ...p, via: { ...via, codigo: { ...via.codigo, senado: undefined } } } : p)
  if ('lista' in destino) return { dicho: destino.lista }
  if ('vacio' in destino) return { dicho: destino.vacio }
  if ('senado' in destino) return { dicho: `«${destino.senado.nombre}» se lee del Senado artículo por artículo y no se compara aquí.` }
  const { titulo, lectura, documento, ref } = destino.norma
  if (lectura.sinTexto) return { dicho: `${titulo} es un PDF escaneado: no hay texto que comparar.` }
  const [numero = ''] = p.articulos
  const bloque = articuloPorNumero(documento.bloques, numero)
  if (!bloque) return { dicho: `No encontré el artículo ${numero} en ${titulo}.` }
  return { dicho: `${bloque.rotulo} de ${titulo}\n   ${lectura.url}\n   ref: ${ref}`, texto: bloque.texto }
}

const normativo = (texto: string): string =>
  compactar(texto, 'ninguna').texto.split('\n').filter((l) => !NOTA_DE_EDITOR.some((r) => r.test(l.trim()))).join('\n')

/** En qué difieren, palabra por palabra, un artículo de cada norma. */
export async function escribirComparacion(pedidoA: PedidoLectura, pedidoB: PedidoLectura): Promise<string> {
  const a = await ladoDe(pedidoA)
  const b = await ladoDe(pedidoB)
  const cabecera = `A: ${a.dicho}\nB: ${b.dicho}`
  if (a.texto === undefined || b.texto === undefined) return `${cabecera}\n\nNo se comparó: falta el texto de un lado.`
  const { iguales, cambios } = diferenciaDeTextos(normativo(a.texto), normativo(b.texto))
  if (!cambios.length) {
    const soloNotas = diferenciaDeTextos(a.texto, b.texto).cambios.length > 0
    const igual = soloNotas ? 'El texto normativo es idéntico; solo difieren las notas del editor' : 'Los dos artículos son textualmente iguales'
    return `${cabecera}\n\n${igual} (${iguales} párrafo(s)).`
  }
  const lineas = cambios.map((c) => `${ROTULO_DE_CAMBIO[c.clase]}: ${c.texto}`)
  return [cabecera, `${iguales} párrafo(s) iguales y ${cambios.length} con diferencias.`, ...lineas, AVISO].join('\n\n')
}
