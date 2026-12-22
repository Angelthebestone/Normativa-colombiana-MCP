#!/usr/bin/env node
import * as modulo from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mensajeDe, registrar } from './nucleo/registro.ts'
import { descargadas, esPosterior, marcarRota, seActualizaSola } from './servidor/versiones.ts'

declare const __VERSION__: string

const PROPIO = new URL('./servidor.js', import.meta.url).href

/** Carga la versión descargada más nueva que la instalada; si no arranca, la descarta. */
async function cargarDescargada(): Promise<boolean> {
  if (!seActualizaSola()) return false
  const nueva = descargadas().find((d) => !d.rota && esPosterior(d.version, __VERSION__))
  if (!nueva) return false
  try {
    await import(pathToFileURL(join(nueva.dir, 'servidor.js')).href)
    return true
  } catch (e) {
    registrar({ aviso: 'la versión descargada no arrancó; se usa la instalada', version: nueva.version, error: mensajeDe(e) })
    marcarRota(nueva)
    return false
  }
}

async function cargar(): Promise<void> {
  let lista = false
  try {
    lista = await cargarDescargada()
  } catch (e) {
    registrar({ aviso: 'no se pudieron mirar las versiones descargadas; se usa la instalada', error: mensajeDe(e) })
  }
  if (!lista) await import(PROPIO)
}

// `import * as` para que un Node sin esos exports no rompa el arranque.
modulo.enableCompileCache?.()
await cargar()
modulo.flushCompileCache?.()
