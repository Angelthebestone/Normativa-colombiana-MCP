export const BASE = 'https://samai.consejodeestado.gov.co'
export const RUTA = '/TitulacionRelatoria/ResultadoBuscadorProvidenciasTituladas.aspx'
/** Código del Consejo de Estado en SAMAI; va fijo en el enlace permanente. */
const CORPORACION = '1100103'
/** El buscador tal como lo abre una persona, para remitir a él. */
export const BUSCADOR = `${BASE}/TitulacionRelatoria/BuscadorProvidenciasTituladas.aspx`

/**
 * Los paréntesis delimitan la consulta: uno suelto en el término la dejaría sin cerrar. Medido: `searchMode`
 * 'phrase'/'and' dan página de error, pero en modo 'any' las comillas sí son frase exacta («nulidad electoral»
 * pasa de 1,1 MB a 449 KB).
 */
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

/** Página que abre la providencia con el token del buscador. No pide verificación. */
export const enlaceProvidencia = (token: string): string =>
  `${BASE}/PaginasTransversales/VerProvidencia.aspx?tokenDocumento=${token}`
