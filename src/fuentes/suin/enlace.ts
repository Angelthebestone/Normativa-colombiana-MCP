export const LEXIS = 'https://lexis.minjusticia.gov.co'

// Visor nuevo que sí pinta el texto (la SPA clásica de suin-juriscol.gov.co sirve vacía); id es visualizacion.
export const enlaceSuin = (id: string | number): string => `${LEXIS}/minjusticia/viewDocument/${id}`

export const claveSuin = (tipo: string, numero: string, anio: string): string =>
  `${tipo.toLowerCase()} ${Number(numero)} ${anio}`
