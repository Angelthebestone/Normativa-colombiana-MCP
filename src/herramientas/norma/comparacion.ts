import { articuloPorNumero } from '../../nucleo/norma/documento.ts'
import { diferenciaDeTextos, type Cambio } from '../../nucleo/norma/diferencia.ts'
import { refATexto } from '../../nucleo/norma/consulta.ts'
import { compactar } from '../../nucleo/respuesta/compacta.ts'
import { cargarNorma } from './cargada.ts'
import { destinoDe } from './destino.ts'
import type { PedidoComparacion, PedidoLectura, Respuesta } from './pedido.ts'

type Lado =
  | {
      readonly clase: 'articulo'
      readonly titulo: string
      readonly url: string
      readonly ref: string
      readonly rotulo: string
      readonly texto: string
    }
  | { readonly clase: 'sin'; readonly motivo: string }

const sin = (motivo: string): Lado => ({ clase: 'sin', motivo })

// Un lado solo se compara si es un texto del que se pudo sacar el artículo pedido; lo demás se dice y no se compara.
async function ladoDe(p: PedidoLectura): Promise<Lado> {
  const destino = await destinoDe(p)
  if (destino.clase === 'candidatas' || destino.clase === 'vacio') return sin(destino.texto)
  if (destino.clase === 'senado') {
    return sin(`«${destino.codigo.nombre}» se lee del Senado artículo por artículo y no se compara aquí.`)
  }
  const cargada = await cargarNorma(destino.ref, destino.hallazgo)
  const titulo = destino.hallazgo?.titulo ?? cargada.lectura.titulo
  if (cargada.lectura.sinTexto) return sin(`${titulo} es un PDF escaneado: no hay texto que comparar.`)
  const numero = p.articulos[0] ?? ''
  const bloque = articuloPorNumero(cargada.documento.bloques, numero)
  if (!bloque) return sin(`No encontré el artículo ${numero} en ${titulo}.`)
  return { clase: 'articulo', titulo, url: cargada.lectura.url, ref: refATexto(destino.ref), rotulo: bloque.rotulo, texto: bloque.texto }
}

const ROTULO_DE_CAMBIO: Record<Cambio['clase'], string> = {
  cambiado: 'CAMBIADO',
  soloEnA: 'SOLO EN A',
  soloEnB: 'SOLO EN B',
}

const rotuloDeLado = (nombre: 'A' | 'B', l: Lado): string =>
  l.clase === 'articulo' ? `${nombre}: ${l.rotulo} de ${l.titulo}\n   ${l.url}\n   ref: ${l.ref}` : `${nombre}: ${l.motivo}`

const AVISO =
  'Diferencia literal de texto, por párrafo y por palabra: [-sale-] {+entra+}. No interpreta el sentido ni dice ' +
  'cuál de las dos normas prima ni cuál rige.'

// Formas de nota del editor medidas el 2026-12-15 en el Gestor: el art. 14 de las Leyes 1437 y 1755 solo difería en
// ellas («Nota: Declarado EXEQUIBLE…», «C-951 de 2014» partido en su propia línea, «Jurisprudencia Vigencia») y
// salían 10 diferencias. Ninguna es texto normativo.
const NOTA_DE_EDITOR = [
  /^\(.*\)$/,
  /^nota\b/i,
  /^(?:jurisprudencia\s+)?vigencia$|^notas?\s+(?:de\s+vigencia|del\s+editor)$|^concordancias$|^legislaci[oó]n\s+anterior$/i,
  /^(?:art[ií]culo|inciso|numeral|par[aá]grafo|literal|aparte)s?\b.{0,40}\b(?:declarad|modificad|adicionad|derogad|subrogad|sustituid)[oa]s?\b/i,
  /^(?:sentencia\s+)?(?:SU|[CT])[-.]?\s?\d+\s+de\s+\d{4}\.?$/i,
]

const normativo = (texto: string): string =>
  compactar(texto, 'ninguna')
    .texto.split('\n')
    .filter((l) => !NOTA_DE_EDITOR.some((r) => r.test(l.trim())))
    .join('\n')

export async function escribirComparacion(p: PedidoComparacion): Promise<Respuesta> {
  const a = await ladoDe(p.a)
  const b = await ladoDe(p.b)
  const cabecera = `${rotuloDeLado('A', a)}\n${rotuloDeLado('B', b)}`
  if (a.clase === 'sin' || b.clase === 'sin') {
    return { clase: 'comparacion', texto: `${cabecera}\n\nNo se comparó: falta el texto de un lado.` }
  }
  const { iguales, cambios } = diferenciaDeTextos(normativo(a.texto), normativo(b.texto))
  if (!cambios.length) {
    const soloNotas = diferenciaDeTextos(a.texto, b.texto).cambios.length > 0
    const igual = soloNotas
      ? 'El texto normativo es idéntico; solo difieren las notas del editor'
      : 'Los dos artículos son textualmente iguales'
    return { clase: 'comparacion', texto: `${cabecera}\n\n${igual} (${iguales} párrafo(s)).` }
  }
  const lineas = cambios.map((c) => `${ROTULO_DE_CAMBIO[c.clase]}: ${c.texto}`)
  const resumen = `${iguales} párrafo(s) iguales y ${cambios.length} con diferencias.`
  return { clase: 'comparacion', texto: `${cabecera}\n\n${resumen}\n\n${lineas.join('\n\n')}\n\n${AVISO}` }
}
