import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { soloTexto, type Contenido } from '../../nucleo/respuesta/contenido.ts'
import { escribirConsulta } from '../lote.ts'
import { escribirListaConsejo } from './consejo.ts'
import { escribirListaConstitucional } from './constitucional.ts'
import { escribirCitadaPor } from './citada_por.ts'
import { validada, type Parametros } from './combinacion.ts'
import { escribirLectura } from './lectura.ts'
import { FUENTE, type Corte, type Pedido, type Respuesta } from './pedido.ts'
import { escribirListaSic } from './sic.ts'
import { escribirListaSuprema } from './suprema.ts'

export { TITULO, DESCRIPCION, ANOTACIONES, esquemaPublicado as schema } from './esquema.ts'
export { GUIA } from './guia.ts'

// La primera línea lo dice porque un listado de candidatas se lee como la providencia si nada lo advierte.
const MODO = {
  lectura: 'Lectura de una providencia.',
  lista: 'Lista de providencias.',
  citada_por: 'Lista de providencias que citan una sentencia.',
} as const
const EN_LOTE = { singular: 'providencia', plural: 'providencias' } as const

async function escribirPedido(p: Pedido): Promise<Respuesta> {
  switch (p.clase) {
    case 'lectura':
      return escribirLectura(p.via, p.params)
    case 'citada_por':
      return escribirCitadaPor(p)
    case 'lista':
      switch (p.corte) {
        case 'constitucional':
          return escribirListaConstitucional(p)
        case 'suprema':
          return escribirListaSuprema(p)
        case 'consejo_estado':
          return escribirListaConsejo(p)
        case 'sic':
          return escribirListaSic(p)
        default: {
          const imposible: never = p
          throw new Error(`No hay listado para ${JSON.stringify(imposible)}`)
        }
      }
    default: {
      const imposible: never = p
      throw new Error(`No hay pedido ${JSON.stringify(imposible)}`)
    }
  }
}

function corteDe(pedido: Pedido): Corte {
  if (pedido.clase === 'lectura') return pedido.via.corte
  return pedido.clase === 'citada_por' ? 'constitucional' : pedido.corte
}

// El texto de una llamada simple con su línea de modo; cada elemento de un lote lleva la suya.
async function textoDelPedido(pedido: Pedido): Promise<Contenido> {
  const corte = corteDe(pedido)
  if (!activa(FUENTE[corte])) return soloTexto(`${MODO[pedido.clase]}\n${avisoApagada(FUENTE[corte])}`)
  const r = await escribirPedido(pedido)
  // La lectura compacta empieza por el texto; la línea de modo queda para listas y para cabecera: true.
  const conModo = r.clase !== 'lectura' || (pedido.clase === 'lectura' && pedido.params.cabecera)
  return soloTexto(conModo ? `${MODO[r.clase]}\n${r.texto}` : r.texto)
}

export function escribir(p: Parametros): Promise<Contenido> {
  return escribirConsulta(validada(p), EN_LOTE, textoDelPedido)
}
