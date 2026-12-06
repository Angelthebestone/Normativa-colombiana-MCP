import { conservar } from '../cache/memoria.ts'

// Solo cuenta repeticiones: olvidar las URLs más viejas acota la memoria de un proceso largo.
const MAXIMO_URLS = 2000

export function crearMetricas() {
  let totalPeticiones = 0
  let totalBytes = 0
  let totalCopias = 0
  let totalRepetidas = 0
  const pedidas = new Map<string, number>()

  function redResumen(): { peticiones: number; bytes: number; repetidas: number; copias: number } {
    return { peticiones: totalPeticiones, bytes: totalBytes, repetidas: totalRepetidas, copias: totalCopias }
  }

  function anotarRed(bytes: number): void {
    totalPeticiones += 1
    totalBytes += bytes
  }

  function anotarUrl(url: string): void {
    const n = (pedidas.get(url) ?? 0) + 1
    conservar(pedidas, url, n, { entradas: MAXIMO_URLS })
    if (n > 1) totalRepetidas += 1
  }

  function anotarCopia(): void {
    totalCopias += 1
  }

  return { redResumen, anotarRed, anotarUrl, anotarCopia }
}

export type Metricas = ReturnType<typeof crearMetricas>
