// «No encontré nada» se lee como «no existe»: el vacío se explica y, si se sabe
// sobre qué fuentes es, se declara. En un solo sitio porque lo usan todas.
export function vacio(que: string, sugerencia: string, lineaAlcance?: string): string {
  return `${lineaAlcance ? `${lineaAlcance}\n\n` : ''}No encontré ${que} en las fuentes consultadas.\n\n${sugerencia}`
}
