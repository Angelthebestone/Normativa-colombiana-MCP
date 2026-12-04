import { validada, type Parametros } from './esquema.ts'
import { escribirLectura } from './lectura.ts'
import { escribirListado } from './listado.ts'

export { TITULO, DESCRIPCION, ANOTACIONES, schema } from './esquema.ts'

// La primera línea lo dice porque un listado de candidatas se lee como la norma si nada lo advierte.
const MODO = { lectura: 'Lectura de una norma.', lista: 'Lista de normas.' } as const

export async function escribir(p: Parametros): Promise<string> {
  const pedido = validada(p)
  const r = pedido.clase === 'lista' ? await escribirListado(pedido) : await escribirLectura(pedido)
  return `${MODO[r.clase]}\n${r.texto}`
}
