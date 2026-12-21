/** La URL de un texto, o `undefined` si no lo es: `URL.parse` no existe antes de Node 22. */
export function leerUrl(texto: string, base?: string): URL | undefined {
  return URL.canParse(texto, base) ? new URL(texto, base) : undefined
}
