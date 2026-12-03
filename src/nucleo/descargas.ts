/** Escritura a disco que nunca reemplaza en silencio un fichero existente. */
import { open, rm } from 'node:fs/promises'

/**
 * Escribe `datos` en `archivo` o, si ya existe, en el primer nombre con sufijo
 * numérico libre (`norma.pdf` → `norma_1.pdf`), y devuelve la ruta escrita.
 * El nombre se reserva al abrirlo con creación exclusiva (`wx`): dos escrituras
 * concurrentes nunca acaban en el mismo archivo y ninguna reemplaza uno que ya
 * existe. Si la escritura falla a medias se borra el archivo recién creado.
 * Lo usan todas las escrituras de la extensión (hoy, `obtener_documento` con `entero`).
 */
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
