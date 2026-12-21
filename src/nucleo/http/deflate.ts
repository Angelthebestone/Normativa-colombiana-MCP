import { Transform } from 'node:stream'
import { createInflate, createInflateRaw } from 'node:zlib'

const tieneCabeceraZlib = ([cmf = 0, flg = 0]: Buffer): boolean => (cmf & 0x0f) === 8 && ((cmf << 8) | flg) % 31 === 0

export function descompresorDeflate(): Transform {
  let interno: Transform | undefined
  let inicio = Buffer.alloc(0)
  const abrir = (salida: Transform, primeros: Buffer): Transform => {
    const d = tieneCabeceraZlib(primeros) ? createInflate() : createInflateRaw()
    d.on('data', (c: Buffer) => salida.push(c))
    d.on('error', (e) => salida.destroy(e))
    return d
  }
  return new Transform({
    transform(chunk: Buffer, _codificacion, listo) {
      if (!interno) {
        inicio = Buffer.concat([inicio, chunk])
        if (inicio.length < 2) return listo()
        interno = abrir(this, inicio)
        const todo = inicio
        inicio = Buffer.alloc(0)
        return void interno.write(todo, () => listo())
      }
      interno.write(chunk, () => listo())
    },
    flush(listo) {
      const d = interno ?? (inicio.length ? abrir(this, inicio) : undefined)
      if (!d) return listo()
      d.once('end', () => listo())
      d.end(interno ? undefined : inicio)
    },
  })
}
