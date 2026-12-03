import { BASE_GESTOR, parseNorma, type Norma } from '../../nucleo/parse/gestor.ts'
import { pdfEsEscaneo } from '../../nucleo/parse/pdf.ts'
import { entero, traer } from './portal.ts'

export async function obtenerNorma(id: string | number): Promise<Norma> {
  const n = entero(id)
  if (!n) throw new Error(`Identificador de norma inválido: ${id}`)
  return parseNorma(await traer(`${BASE_GESTOR}/norma.php?i=${n}`), n)
}

// Solo se pide el PDF cuando el HTML vino sin texto, para distinguir escaneo de vacío.
export async function pdfEscaneado(id: string | number): Promise<boolean> {
  try {
    return pdfEsEscaneo(await traer(`${BASE_GESTOR}/norma_pdf.php?i=${entero(id)}`))
  } catch {
    return false // sin PDF no hay nada que afirmar; se informa como "sin texto" a secas
  }
}
