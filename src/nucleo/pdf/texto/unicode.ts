const COMPATIBILIDAD = /([ µ;ຳ -  Ωﬀ-ﬄﬆﬠ-זּטּ-לּמּנּסּףּפּצּ-ﮡﮤ-ﮩﮮ-ﮱﯓ-ﯜﯞ-ﯧﯪ-ﯸﯼﯽﰀ-ﱝﱤ-ﳱﳵ-ﴽﶈﷴﷺﷻﹱﹷﹹﹻﹽ]+)|(ﬅ+)/gu
// Los caracteres de control, salvo tabulador y saltos de línea.
// oxlint-disable-next-line no-control-regex -- quitarlos es justo lo que hace
const CONTROL = /[\0-\x08\x0b\x0c\x0e-\x1f\x7f]/g

/** Descompone las ligaduras y formas de compatibilidad («ﬁ» en «fi») y quita los caracteres de control. */
export const normalizarUnicode = (texto: string): string =>
  texto.replace(CONTROL, '').replace(COMPATIBILIDAD, (_, rango: string | undefined) => (rango ? rango.normalize('NFKC') : 'ſt'))
