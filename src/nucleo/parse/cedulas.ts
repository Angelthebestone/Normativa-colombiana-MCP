const OMITIDA = '[cédula omitida]'
const ROTULO = String.raw`(?:\bc[eé]dulas?\b(?:\s+de\s+(?:ciudadan[ií]a|extranjer[ií]a))?|(?<![\p{L}.])C\s?\.\s?(?:C|E)\b\.?|(?<![\p{L}.])CC\b|\bidentificad[oa]s?\s+con\s+C\.)`
const NUMERO = String.raw`\d(?:[\d.,']|\s(?=\d{3}\b)){4,14}\d`
// Hasta 20 caracteres entre el rótulo y la cifra («No.», «número», «#»), sin otra cifra ni un NIT por medio.
const CEDULA = new RegExp(String.raw`(${ROTULO}(?:(?!NIT)[^\d\n]){0,20}?)${NUMERO}(?:(?:\s*,\s*|\s+y\s+)${NUMERO})*(?![\d-])`, 'giu')

/** El texto sin los números de cédula. @example sinCedulas('con C.C. No. 12.345.678') // 'con C.C. No. [cédula omitida]' */
export const sinCedulas = (texto: string): string => texto.replace(CEDULA, `$1${OMITIDA}`)
