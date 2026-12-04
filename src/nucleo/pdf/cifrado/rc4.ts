/** RC4 (el cifrado de PDF 1.1–1.4 con V1/V2). node:crypto ya no lo trae: son veinte líneas. */
export function rc4(clave: Uint8Array, datos: Uint8Array): Uint8Array {
  const s = new Uint8Array(256)
  for (let i = 0; i < 256; i++) s[i] = i
  let j = 0
  for (let i = 0; i < 256; i++) {
    j = (j + (s[i] ?? 0) + (clave[i % clave.length] ?? 0)) & 0xff
    const t = s[i] ?? 0
    s[i] = s[j] ?? 0
    s[j] = t
  }
  const salida = new Uint8Array(datos.length)
  let i = 0
  j = 0
  for (let k = 0; k < datos.length; k++) {
    i = (i + 1) & 0xff
    j = (j + (s[i] ?? 0)) & 0xff
    const t = s[i] ?? 0
    s[i] = s[j] ?? 0
    s[j] = t
    salida[k] = (datos[k] ?? 0) ^ (s[((s[i] ?? 0) + (s[j] ?? 0)) & 0xff] ?? 0)
  }
  return salida
}
