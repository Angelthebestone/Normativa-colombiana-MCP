import type { Registro } from '../../nucleo/dominios/portal.ts'

/** Lo que responde una fuente ante un número que podría ser una cédula: no se consulta. */
export const sinConsultarCedula = (id: string, enlace: string): Registro => ({
  id,
  titulo: 'No se consultó: esta fuente solo recibe el NIT de una persona jurídica (nueve cifras que empiezan por 8 o 9); otro número podría ser una cédula.',
  datos: [],
  enlace,
})

export const SOLO_POR_NIT = 'solo se consulta por NIT: busca el nombre sin fuente y usa el nit del resultado.'
