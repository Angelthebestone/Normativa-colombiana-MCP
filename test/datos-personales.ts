/**
 * Lo que en una salida tiene forma de cédula, correo o teléfono, datos que `persona` nunca publica.
 * El hallazgo no repite el valor, para que un fallo no lo deje en un registro.
 * Ejemplo: `datosPersonales('Matrícula: 10000\ncédula 1.000.000')` → `[{ clase: 'cedula', renglon: 2 }]`.
 */
export type DatoPersonal = { readonly clase: 'cedula' | 'correo' | 'telefono'; readonly renglon: number }

const REGLAS: ReadonlyArray<readonly [DatoPersonal['clase'], RegExp]> = [
  ['correo', /[\p{L}\p{N}._%+-]+(?:@|&#64;)[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/u],
  // Celular (3XX) y fijo (60X) de diez cifras, o un número rotulado como teléfono.
  ['telefono', /(?<![\w$.,-])(?:\+?57[ -]?)?(?:3\d{2}|60[1-8])[ -]?\d{3}[ -]?\d{4}(?![\w-]|[.,]\d)/],
  ['telefono', /(?:tel[eé]fonos?|celular|\btel\.|\bfax)[^\d\n]{0,15}\d{7}/i],
  ['cedula', /(?:c[eé]dulas?|\bC\.\s?C\.|\bCC\b|documento de identidad)[^\d\n]{0,40}?\d[\d.' ]{3,}\d/i],
  // Sin rótulo: de 7 a 11 cifras seguidas o con puntos de millar. Quedan fuera las tarjetas y matrículas (hasta 6),
  // lo que lleva guion o letra pegados (matrículas, ids de SIGEP, ORCID, fechas), el dinero y el código RH (000…).
  // En una serie de `datos` un valor grande casa aquí: esa herramienta decide sobre qué campos la pasa.
  ['cedula', /(?<![\w$.,-]|\$ )(?!000)(?:\d{1,3}(?:\.\d{3}){2,3}|\d{7,11})(?![\w-]|[.,]\d)/],
]

export const datosPersonales = (texto: string): ReadonlyArray<DatoPersonal> =>
  texto.split('\n').flatMap((linea, i) => {
    const regla = REGLAS.find(([, patron]) => patron.test(linea))
    return regla ? [{ clase: regla[0], renglon: i + 1 }] : []
  })
