/** `obtener_documento` con entero o ruta_destino: escribir la providencia a disco. */
import { mkdir, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { trocear } from '../../nucleo/parse/fragmentos.ts'
import { escribirSinColision } from '../../nucleo/descargas.ts'
import * as corte from '../../fuentes/jurisprudencia/corte/index.ts'
import * as suprema from '../../fuentes/jurisprudencia/cortesuprema.ts'
import type { Resueltas } from './esquema.ts'

async function textoDe(p: Resueltas): Promise<{ texto: string; origen: string }> {
  if (p.fuente === 'corte' && p.ruta) {
    const d = await corte.obtenerTexto(p.ruta)
    return { texto: d.texto, origen: d.url }
  }
  if (p.fuente === 'suprema' && p.ruta) {
    const d = await suprema.obtenerTexto(p.ruta, p.sala as (typeof suprema.SALAS)[number])
    if (!d) throw new Error(`No encontré la providencia "${p.ruta}" en la sala ${p.sala}: no se puede guardar.`)
    return { texto: d.texto, origen: p.ruta }
  }
  // El Consejo de Estado no publica un archivo: su texto sale del PDF del visor.
  throw new Error('entero/ruta_destino no aplica a fuente="consejo": pide el texto sin entero o ábrelo en el visor.')
}

/** Se escribe a disco y se devuelve la ruta con un trozo de lectura; nunca el documento entero. */
export async function enteroDocumento(p: Resueltas, tope: number): Promise<string> {
  const destino = p.ruta_destino ?? (await mkdtemp(join(tmpdir(), 'normativa-')))
  const { texto, origen } = await textoDe(p)
  await mkdir(destino, { recursive: true })
  // Con sufijo si ya existe: guardar dos veces no reemplaza el primero.
  const txt = await escribirSinColision(join(destino, `texto-${p.fuente}.txt`), texto)
  return `Archivo guardado en: ${txt} (${texto.length} caracteres).\n\nURL de origen: ${origen}\n\n--- Texto (primeros caracteres) ---\n${trocear(texto, 0, tope).texto}`
}
