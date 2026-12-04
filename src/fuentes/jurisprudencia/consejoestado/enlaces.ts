export const BASE = 'https://samai.consejodeestado.gov.co'
export const RUTA = '/TitulacionRelatoria/ResultadoBuscadorProvidenciasTituladas.aspx'
const CORPORACION = '1100103'
export const BUSCADOR = `${BASE}/TitulacionRelatoria/BuscadorProvidenciasTituladas.aspx`

// Medido: searchMode 'phrase'/'and' dan error; en 'any' las comillas dan frase exacta.
export function enlaceBusqueda(texto: string, pagina: number, exacto = true): string {
  const consulta = texto.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim()
  const dic = JSON.stringify({
    corporacion: CORPORACION,
    modo: '2',
    filtro: '',
    busqueda: exacto ? `("${consulta}")` : `(${consulta})`,
    searchMode: 'any',
    PaginaActual: String(Math.max(0, pagina)),
  })
  return `${BASE}${RUTA}?BusquedaDictionary=${encodeURIComponent(dic)}`
}

export const enlaceProvidencia = (token: string): string =>
  `${BASE}/PaginasTransversales/VerProvidencia.aspx?tokenDocumento=${token}`
