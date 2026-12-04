export function vacio(que: string, sugerencia: string, lineaAlcance?: string): string {
  return `${lineaAlcance ? `${lineaAlcance}\n\n` : ''}No encontré ${que} en las fuentes consultadas.\n\n${sugerencia}`
}
