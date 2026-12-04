import { cargar, textoDe } from '../../../nucleo/parse/limpieza.ts'
import { rutaDeSentencia } from '../../../nucleo/citas/index.ts'
import { BASE, pedir } from './relatoria.ts'

export async function obtenerTexto(ruta: string): Promise<{ url: string; texto: string }> {
  const limpia = ruta.replace(/^https?:\/\/[^/]+\/relatoria\//i, '').replace(/^\/+/, '')
  if (!/^[\w./-]+\.html?$/i.test(limpia)) {
    const porCita = rutaDeSentencia(ruta)
    if (porCita) return obtenerTexto(porCita)
    throw new Error(`Ruta de providencia inválida: ${ruta}. Se espera "2024/T-099-24.htm" o la cita "T-099/24".`)
  }
  const url = `${BASE}/${limpia}`
  const html = await pedir(url)
  // Ruta inexistente devuelve el armazón de la SPA Angular (no 404).
  if (html.includes('data-beasties-container') || /<title>\s*CORTE CONSTITUCIONAL DE COLOMBIA/i.test(html)) {
    throw new NoExisteProvidencia(limpia)
  }
  return { url, texto: textoDe(cargar(html), 'body') }
}

export class NoExisteProvidencia extends Error {
  constructor(ruta: string) {
    super(`No existe una providencia en la ruta "${ruta}". Verifícala con jurisprudencia con corte="constitucional".`)
    this.name = 'NoExisteProvidencia'
  }
}
