export const LEXIS = 'https://lexis.minjusticia.gov.co'

export const enlaceSuin = (id: string | number): string => `${LEXIS}/minjusticia/viewDocument/${id}`

export const claveSuin = (tipo: string, numero: string, anio: string): string =>
  `${tipo.toLowerCase()} ${Number(numero)} ${anio}`
