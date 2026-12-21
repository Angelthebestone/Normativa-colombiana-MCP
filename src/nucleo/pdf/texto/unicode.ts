const COMPATIBILIDAD = /([ µ;ຳ -  Ωﬀ-ﬄﬆﬠ-זּטּ-לּמּנּסּףּפּצּ-ﮡﮤ-ﮩﮮ-ﮱﯓ-ﯜﯞ-ﯧﯪ-ﯸﯼﯽﰀ-ﱝﱤ-ﳱﳵ-ﴽﶈﷴﷺﷻﹱﹷﹹﹻﹽ]+)|(ﬅ+)/gu

const esControl = (caracter: string): boolean => {
  const codigo = caracter.codePointAt(0) ?? 0
  return codigo < 0x20 ? codigo !== 0x09 && codigo !== 0x0a && codigo !== 0x0d : codigo === 0x7f
}

export function normalizarUnicode(texto: string): string {
  const limpio = [...texto].filter((caracter) => !esControl(caracter)).join("")
  return limpio.replace(COMPATIBILIDAD, (_todo, rango: string | undefined) => (rango ? rango.normalize("NFKC") : "ſt"))
}
