import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { escribirListaConsejo } from './consejo.ts'
import { escribirListaConstitucional } from './constitucional.ts'
import { escribirCitadaPor } from './citada_por.ts'
import { validada, type Parametros } from './esquema.ts'
import { escribirLectura } from './lectura.ts'
import { FUENTE, type Pedido, type Respuesta } from './pedido.ts'
import { escribirListaSic } from './sic.ts'
import { escribirListaSuprema } from './suprema.ts'

export { TITULO, DESCRIPCION, ANOTACIONES, schema } from './esquema.ts'

// La primera línea lo dice porque un listado de candidatas se lee como la providencia si nada lo advierte.
const MODO = {
  lectura: 'Lectura de una providencia.',
  lista: 'Lista de providencias.',
  citada_por: 'Lista de providencias que citan una sentencia.',
} as const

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

export async function escribir(p: Parametros): Promise<string> {
  const pedido = validada(p)
  const corte =
    pedido.clase === 'lectura' ? pedido.via.corte : pedido.clase === 'citada_por' ? 'constitucional' : pedido.corte
  if (!activa(FUENTE[corte])) return `${MODO[pedido.clase]}\n${avisoApagada(FUENTE[corte])}`
  const r = await escribirPedido(pedido)
  return `${MODO[r.clase]}\n${r.texto}`
}
