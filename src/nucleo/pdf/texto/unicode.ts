/** Normalización de los caracteres que pdf.js cambia al reconstruir el texto. */

// pdf.js normaliza un conjunto fijo de caracteres de compatibilidad (ligaduras
// «fi», «fl», espacios finos, letras de presentación). Se copia su lista: sin
// esto, «oficial» sale «oﬁcial» y no coincide con lo que veía el usuario.
const COMPATIBILIDAD = /([ µ;ຳ -  Ωﬀ-ﬄﬆﬠ-זּטּ-לּמּנּסּףּפּצּ-ﮡﮤ-ﮩﮮ-ﮱﯓ-ﯜﯞ-ﯧﯪ-ﯸﯼﯽﰀ-ﱝﱤ-ﳱﳵ-ﴽﶈﷴﷺﷻﹱﹷﹹﹻﹽ]+)|(ﬅ+)/gu

// Los caracteres de control que algunos generadores dejan al cerrar línea no son texto: pdf.js no
// los emite y un 0x01 en medio de la norma solo rompe la búsqueda literal (medido el 2026-12-04 en
// la Ley 2208 de 2022 del Mintrabajo).
const esControl = (caracter: string): boolean => {
  const codigo = caracter.codePointAt(0) ?? 0
  // Los tres blancos que sí llevan el texto: tab, LF y CR.
  return codigo < 0x20 ? codigo !== 0x09 && codigo !== 0x0a && codigo !== 0x0d : codigo === 0x7f
}

export function normalizarUnicode(texto: string): string {
  const limpio = [...texto].filter((caracter) => !esControl(caracter)).join("")
  return limpio.replace(COMPATIBILIDAD, (_todo, rango: string | undefined) => (rango ? rango.normalize("NFKC") : "ſt"))
}
