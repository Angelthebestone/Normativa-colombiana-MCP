import type { Codigo } from '../../nucleo/norma/codigos.ts'
import type { ConsultaNorma } from '../../nucleo/norma/consulta.ts'
import type { SeccionAnla } from '../../fuentes/normas/actos.ts'
import type { BloqueImagen } from '../../nucleo/respuesta/contenido.ts'
import type { Lote } from '../lote.ts'

export type Seccion = 'considerandos' | 'historial' | 'jurisprudencia'

// Por dónde se llega a la norma: la ref que devolvió una lista o una identidad (tipo, número y año),
// que puede ser además un código conocido por su nombre o por su número.
export type Via =
  | { readonly clase: 'ref'; readonly ref: string }
  | { readonly clase: 'identidad'; readonly consulta: ConsultaNorma; readonly codigo?: Codigo }

export type PedidoLectura = {
  readonly via: Via
  readonly articulos: ReadonlyArray<string>
  readonly buscar?: string | undefined
  readonly seccion?: Seccion | undefined
  readonly historialDesde?: number | undefined
  readonly desde: number
  readonly limite: number
  readonly limiteCaracteres: number
  readonly avisos: ReadonlyArray<string>
}

export type PedidoLista = {
  readonly consulta: ConsultaNorma
  readonly limite: number
  readonly avisos: ReadonlyArray<string>
}

export type PedidoTema = {
  readonly tema: string
  readonly limite: number
  readonly tipo?: string | undefined
  readonly anio?: string | undefined
}

// El tema de ANLA no es un tema del Gestor: es una de las secciones con que Eureka clasifica el
// licenciamiento ambiental, y el portal pagina esa sección por su cuenta.
export type PedidoAnla = {
  readonly tema: string
  readonly clave: SeccionAnla
  readonly tipo?: string | undefined
  readonly anio?: string | undefined
  readonly desde: number
}

export type Pedido =
  | ({ readonly clase: 'lectura' } & PedidoLectura)
  | ({ readonly clase: 'lista' } & PedidoLista)
  | ({ readonly clase: 'tema' } & PedidoTema)
  | ({ readonly clase: 'anla' } & PedidoAnla)

// Lo que pide la llamada: una norma, una lista o el lote que las pide todas de una vez.
export type Consulta = Pedido | Lote<Pedido>

// `imagenes` solo viene en la lectura de un PDF escaneado: cada página, como imagen para el modelo.
export type Respuesta = {
  readonly clase: 'lectura' | 'lista'
  readonly texto: string
  readonly imagenes?: ReadonlyArray<BloqueImagen>
}
