
// pdf.js normaliza ligaduras y espacios de compatibilidad; sin esto «oficial» sale «oﬁcial».
const COMPATIBILIDAD = /([ µ;ຳ -  Ωﬀ-ﬄﬆﬠ-זּטּ-לּמּנּסּףּפּצּ-ﮡﮤ-ﮩﮮ-ﮱﯓ-ﯜﯞ-ﯧﯪ-ﯸﯼﯽﰀ-ﱝﱤ-ﳱﳵ-ﴽﶈﷴﷺﷻﹱﹷﹹﹻﹽ]+)|(ﬅ+)/gu

// Los caracteres de control no son texto y rompen la búsqueda literal (medido el 2026-12-04 en la Ley 2208 de 2022).
const esControl = (caracter: string): boolean => {
  const codigo = caracter.codePointAt(0) ?? 0
  return codigo < 0x20 ? codigo !== 0x09 && codigo !== 0x0a && codigo !== 0x0d : codigo === 0x7f
}

export function normalizarUnicode(texto: string): string {
  const limpio = [...texto].filter((caracter) => !esControl(caracter)).join("")
  return limpio.replace(COMPATIBILIDAD, (_todo, rango: string | undefined) => (rango ? rango.normalize("NFKC") : "ſt"))
}
