/** Estado mutable de la reconstrucción de una página: qué trozo se está armando y con qué métricas. */
import type { Matriz } from './matriz.ts'

export type ItemTexto = { readonly str: string; readonly hasEOL: boolean }

export type EstadoTexto = {
  tamano: number
  escalaHorizontal: number
  espaciadoCaracter: number
  espaciadoPalabra: number
  subida: number
  matrizTexto: Matriz
  matrizLinea: Matriz
}

export type EstadoItem = {
  inicializado: boolean
  str: string[]
  totalAncho: number
  ancho: number
  alto: number
  prevTransform: Matriz | null
  prevTextRise: number
  escalaAvance: number
  minEspacioFlujo: number
  maxEspacioFlujo: number
  minEspacioSeguimiento: number
  maxEspacioNegativo: number
  noEsEspacio: number
  transform: Matriz | null
  nombreFuente: string
  tieneEOL: boolean
}
