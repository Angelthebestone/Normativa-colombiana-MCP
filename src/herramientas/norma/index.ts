import { validada, type Parametros } from './esquema.ts'
import { escribirLectura } from './lectura.ts'
import { escribirListado } from './listado.ts'
import type { Pedido, Respuesta } from './pedido.ts'
import { escribirTema } from './tematica.ts'

export { TITULO, DESCRIPCION, ANOTACIONES, schema } from './esquema.ts'

// La primera línea lo dice porque un listado de candidatas se lee como la norma si nada lo advierte.
const MODO = { lectura: 'Lectura de una norma.', lista: 'Lista de normas.' } as const

function escribirPedido(pedido: Pedido): Promise<Respuesta> {
  switch (pedido.clase) {
    case 'tema':
      return escribirTema(pedido)
    case 'lista':
      return escribirListado(pedido)
    case 'lectura':
      return escribirLectura(pedido)
    default: {
      const imposible: never = pedido
      return imposible
    }
  }
}

export async function escribir(p: Parametros): Promise<string> {
  const r = await escribirPedido(validada(p))
  return `${MODO[r.clase]}\n${r.texto}`
}
