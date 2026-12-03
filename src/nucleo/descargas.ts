/** Escritura a disco que nunca reemplaza en silencio un fichero existente. */
import { open, rm } from 'node:fs/promises'

// `wx` reserva el nombre: dos escrituras concurrentes no acaban en el mismo
// archivo y ninguna reemplaza uno existente (`norma.pdf` → `norma_1.pdf`).
export async function escribirSinColision(archivo: string, datos: string | Uint8Array): Promise<string> {
  const sinExt = archivo.replace(/\.\w+$/, '')
  const ext = archivo.slice(sinExt.length)
  for (let sufijo = 0; ; sufijo++) {
    const candidato = sufijo === 0 ? archivo : `${sinExt}_${sufijo}${ext}`
    let fh
    try {
      fh = await open(candidato, 'wx')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') continue
      throw e
    }
    try {
      await fh.writeFile(datos)
    } catch (e) {
      await fh.close()
      await rm(candidato, { force: true })
      throw e
    }
    await fh.close()
    return candidato
  }
}
