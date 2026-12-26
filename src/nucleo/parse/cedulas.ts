const OMITIDA = '[cédula omitida]'
const ROTULO = String.raw`(?:\bc[eé]dulas?\b(?:\s+de\s+(?:ciudadan[ií]a|extranjer[ií]a))?|\btarjetas?\s+de\s+identidad\b|\bregistros?\s+civil(?:es)?\b|(?<![\p{L}.])T\s?\.\s?I\b\.?|(?<![\p{L}.])C\s?\.\s?(?:C|E)\b\.?|(?<![\p{L}.])CC\b|\bidentificad[oa]s?\s+con\s+C\.)`
const NUMERO = String.raw`\d(?:[\d.,']|\s(?=\d{3}\b)){4,14}\d`
// Hasta 20 caracteres entre el rótulo y la cifra («No.», «número», «#»), sin otra cifra ni un NIT por medio.
const CEDULA = new RegExp(String.raw`(${ROTULO}(?:(?!NIT)[^\d\n]){0,20}?)${NUMERO}(?:(?:\s*,\s*|\s+y\s+)${NUMERO})*(?![\d-])`, 'giu')

/** El texto sin los números de cédula. @example sinCedulas('con C.C. No. 12.345.678') // 'con C.C. No. [cédula omitida]' */
const sinCedulas = (texto: string): string => texto.replace(CEDULA, `$1${OMITIDA}`)

const CORREO = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g

/** El texto de una celda sin las cédulas ni los correos escritos dentro de él. */
export const sinDatosPersonales = (texto: string): string => sinCedulas(texto).replace(CORREO, '[correo omitido]')

// Una tabla de partes trae la cédula sin rótulo: cifra suelta de 7 a 11 dígitos que no sea dinero ni parte de un radicado.
const SUELTA = /(?<!(?:conmutador|pbx|l[ií]nea\s+gratuita)[^\n]{0,20})(?<![\w$.,-]|\$\s{1,3})(?!000)(?:\d{1,3}(?:\.\d{3}){2,3}|\d{7,11})(?![\w-]|[.,]\d|\s*(?:pesos|millones|m\/cte))/gi
const CORREO_PERSONAL = /[\p{L}\p{N}._%+-]+@(?![\p{L}\p{N}.-]*\.gov\.co\b)[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/giu

/** Un acto o una sentencia sin cédulas ni correos que no sean de una entidad pública. */
export const sinCedulasNiCorreos = (texto: string): string => sinCedulas(texto).replace(CORREO_PERSONAL, '[correo omitido]')

/** Para textos con tablas de partes: además de las rotuladas, omite las cifras sueltas y los correos personales. @example sinDatosDePersonas('NOMBRE\n16.880.929') // 'NOMBRE\n[número omitido]' */
export const sinDatosDePersonas = (texto: string): string => sinCedulasNiCorreos(texto).replace(SUELTA, '[número omitido]')
