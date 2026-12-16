import type { Contenido } from '../../nucleo/respuesta/contenido.ts'
import { escribirConsulta } from '../lote.ts'
import { escribirComparacion } from './comparacion.ts'
import { validada, type Parametros } from './combinacion.ts'
import { VIGENCIA_SIN_SUIN } from './cargada.ts'
import { escribirLectura } from './lectura.ts'
import { escribirListado } from './listado.ts'
import { escribirTemaAnla } from './tema_anla.ts'
import type { Pedido, Respuesta } from './pedido.ts'
import { escribirTema } from './tematica.ts'

export { TITULO, DESCRIPCION, ANOTACIONES, esquemaPublicado as schema } from './esquema.ts'
export { GUIA } from './guia.ts'

// La primera línea lo dice porque un listado de candidatas se lee como la norma si nada lo advierte.
const MODO = {
  lectura: 'Lectura de una norma.',
  lista: 'Lista de normas.',
  comparacion: 'Comparación de dos artículos.',
} as const
const EN_LOTE = { singular: 'norma', plural: 'normas' } as const

function escribirPedido(pedido: Pedido): Promise<Respuesta> {
  switch (pedido.clase) {
    case 'tema':
      return escribirTema(pedido)
    case 'anla':
      return escribirTemaAnla(pedido)
    case 'lista':
      return escribirListado(pedido)
    case 'lectura':
      return escribirLectura(pedido)
    case 'comparacion':
      return escribirComparacion(pedido)
    default: {
      const imposible: never = pedido
      return imposible
    }
  }
}

// La lectura compacta empieza por el texto: la línea de modo solo va con cabecera o en listas y comparaciones,
// que es donde una lista de candidatas podría leerse como la norma.
const conModo = (pedido: Pedido, r: Respuesta): boolean =>
  r.clase !== 'lectura' || (pedido.clase === 'lectura' && pedido.cabecera)

// El texto de una llamada simple con su línea de modo; en un lote cada elemento lleva la suya y las imágenes van detrás.
async function contenidoDelPedido(pedido: Pedido): Promise<Contenido> {
  const r = await escribirPedido(pedido)
  return { texto: conModo(pedido, r) ? `${MODO[r.clase]}\n${r.texto}` : r.texto, imagenes: r.imagenes ?? [] }
}

// El aviso fijo de SUIN caído sale una vez por respuesta, no una por norma del lote.
function unaVez(texto: string, linea: string): string {
  let vista = false
  return texto
    .split('\n')
    .filter((l) => {
      if (l !== linea) return true
      if (vista) return false
      vista = true
      return true
    })
    .join('\n')
}

export async function escribir(p: Parametros): Promise<Contenido> {
  const c = await escribirConsulta(validada(p), EN_LOTE, contenidoDelPedido)
  return { ...c, texto: unaVez(c.texto, VIGENCIA_SIN_SUIN) }
}
