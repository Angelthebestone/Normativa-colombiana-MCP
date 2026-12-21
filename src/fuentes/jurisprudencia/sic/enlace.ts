const RELATORIA = 'https://relatoria.sic.gov.co'

const INDICE = `${RELATORIA}/sic-relatoria-idx/_search`

export const enlaceVisor = (id: string): string =>
  `${RELATORIA}/visor-relatorias/${encodeURIComponent(id)}/relatoria`

export const urlConsulta = (fuente: Record<string, unknown>): string =>
  `${INDICE}?source=${encodeURIComponent(JSON.stringify(fuente))}&source_content_type=application/json`
