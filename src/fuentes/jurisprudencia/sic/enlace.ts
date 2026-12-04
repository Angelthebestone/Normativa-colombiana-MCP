export const RELATORIA = 'https://relatoria.sic.gov.co'

// Medido el 2026-12-04: Elasticsearch abierto, sin sesión ni captcha; una búsqueda tarda ~700 ms.
export const INDICE = `${RELATORIA}/sic-relatoria-idx/_search`

export const enlaceVisor = (id: string): string =>
  `${RELATORIA}/visor-relatorias/${encodeURIComponent(id)}/relatoria`

// La consulta va por GET en el parámetro `source`, que es la forma medida; el POST con cuerpo no se probó.
export const urlConsulta = (fuente: Record<string, unknown>): string =>
  `${INDICE}?source=${encodeURIComponent(JSON.stringify(fuente))}&source_content_type=application/json`
