import { PdfIlegibleError } from '../errores.ts'
import { esBlanco, Lector, vistaDe } from '../lexico.ts'
import type { Objeto } from '../tipos.ts'

const MAXIMO_OPERACIONES = 2_000_000
const CONSTANTES = new Set(['true', 'false', 'null'])
const TRAS_IMAGEN = '/[<('

// Una imagen incrustada va de BI a EI, con sus bytes en crudo tras ID.
function saltarImagen(lector: Lector, datos: Buffer): void {
  for (;;) {
    lector.saltarEspacios()
    if (lector.byte < 0) return
    if (lector.enObjeto()) {
      lector.leerObjeto(false)
      continue
    }
    const palabra = lector.leerPalabra()
    if (palabra === 'EI') return
    if (palabra === 'ID') break
    if (!palabra) lector.pos++
  }
  if (esBlanco(lector.byte)) lector.pos++
  for (let i = lector.pos; (i = datos.indexOf('EI', i + 1, 'latin1')) >= 0; ) {
    const despues = datos[i + 2]
    if (!esBlanco(datos[i - 1]) || (despues !== undefined && !esBlanco(despues) && !TRAS_IMAGEN.includes(String.fromCharCode(despues)))) continue
    lector.pos = i + 2
    return
  }
  lector.pos = datos.length
}

/** Recorre un flujo de contenido y entrega cada operador con sus operandos. */
export function recorrerContenido(datos: Uint8Array, operar: (operador: string, operandos: ReadonlyArray<Objeto>) => void): void {
  const lector = new Lector(datos)
  let operandos: Objeto[] = []
  for (let n = 0; ; n++) {
    lector.saltarEspacios()
    if (lector.byte < 0) return
    if (n >= MAXIMO_OPERACIONES) throw new PdfIlegibleError('la página tiene más de 2 millones de operaciones')
    if (lector.enNumero()) operandos.push(lector.leerNumero())
    else if (lector.enObjeto()) operandos.push(lector.leerObjeto(false))
    else {
      const palabra = lector.leerPalabra()
      if (!palabra) lector.pos++
      else if (CONSTANTES.has(palabra)) operandos.push(null)
      else {
        if (palabra === 'BI') saltarImagen(lector, vistaDe(datos))
        operar(palabra, operandos)
        operandos = []
      }
    }
  }
}
