import { z } from 'zod'
import { conPocaMemoria, ES_V8 } from '../../../nucleo/documento/memoria_v8.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { textoDePdf } from '../../../nucleo/pdf/texto/index.ts'
import { fechaBogota } from '../../../nucleo/fecha.ts'
import { descargar, indiceDeFichero } from './fichero.ts'

export const URL_ACE = 'https://www2.aladi.org/biblioteca/publicaciones/aladi/acuerdos/ace/pt/ACE72/web/04_Anexo_II_Ap_2_BR_CO.pdf'
// Margen por categoría según el Anexo II del ACE 72, con sus fechas de desgravación.
export const CATEGORIAS: Readonly<Record<string, string>> = {
  A: 'margen de preferencia del 100 %',
  B: 'margen del 100 % desde 2018',
  C: 'margen del 100 % desde 2018',
  D: 'margen del 100 % desde 2018',
  E: 'margen del 100 % desde 2018',
}

const texto = z.string()
const INDICE = z.object({ filas: z.array(z.object({ c: texto, d: texto, k: texto, n: texto })) })

const CABECERA = /^(?:\d{1,4}|ANEXO .*|Ap[êe]ndice \d.*|Notas Explicativas.*|C[óo]digo|NALADI.*|Prefer[êe]ncias outorgadas pela|Republica Federativa.*|Rep[úu]blica da Col[ôo]mbia|Cronograma Nota|Explicativa)$/

/** Toda línea del apéndice; `n` es su nota explicativa y sin categoría («Ver Apêndice 4.2») va con su texto literal y `k` vacía. */
function filasDe(pdf: string): ReadonlyArray<{ c: string; d: string; k: string; n: string }> {
  const bloques: string[] = []
  for (const linea of pdf.split('\n').map((l) => l.trim()).filter((l) => l && !CABECERA.test(l))) {
    if (/^\d{8}\b/.test(linea)) bloques.push(linea)
    else if (bloques.length) bloques[bloques.length - 1] += ` ${linea}`
  }
  return bloques.map((b) => {
    const partes = /^(\d{8}) (.*?) ([A-Z]{1,2})((?: \(?\d{1,2}\)?)*)$/.exec(b)
    return partes ? { c: partes[1]!, d: partes[2]!, k: partes[3]!, n: partes[4]!.trim() } : { c: b.slice(0, 8), d: b.slice(8).trim(), k: '', n: '' }
  })
}

async function armar(): Promise<z.output<typeof INDICE>> {
  const pdf = await descargar(URL_ACE)
  // Leer los 2,6 MB del PDF sin ahorrar memoria subía el pico de la consulta de 130 a 330 MB (medido el 2026-12-29).
  const filas = filasDe(conPocaMemoria(ES_V8, () => textoDePdf(pdf).texto))
  if (filas.length < 5_000 || !filas.some((f) => f.c === '09011110' && f.k === 'A')) throw new CanarioError(`ALADI: el apéndice del ACE 72 solo dio ${filas.length} líneas`)
  return { filas: [...filas].sort((a, b) => (a.c < b.c ? -1 : 1)) }
}

// El acuerdo no cambia de mes a mes: se vuelve a leer una vez al mes.
export const indiceAce = () => indiceDeFichero(`br-ace-notas:${fechaBogota().slice(0, 7)}`, INDICE, armar)
