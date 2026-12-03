/**
 * Lista los `export` de `src/` que ningún otro fichero del repo nombra.
 *
 * Un nombre exportado que no aparece fuera de su fichero es código que nadie
 * puede ejecutar: se borra. La búsqueda cubre también `scripts/` y `test/`, así
 * que lo que solo usan las pruebas no sale aquí. Sale con código 1 si hay
 * alguno, como `inalcanzables.ts`, para que la puerta lo detecte.
 */

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const DECLARACION = /^export\s+(?:declare\s+)?(?:async\s+)?(?:const|let|var|function|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/gm
const LISTA = /^export\s+(?:type\s+)?\{([^}]*)\}/gm
const POR_DEFECTO = /^export\s+default\s+(?:async\s+)?(?:function|class)\s*([A-Za-z_$][\w$]*)/m

const DEL_REPO = [...repositorio('src'), ...repositorio('scripts'), ...repositorio('test')]

function repositorio(raiz: string): string[] {
  return (readdirSync(raiz, { recursive: true }) as string[])
    .map((f) => join(raiz, f).replace(/\\/g, '/'))
    .filter((f) => f.endsWith('.ts'))
}

/** Los nombres que un fichero pone a disposición de otro. */
function exportados(texto: string): string[] {
  const nombres: string[] = []
  for (const m of texto.matchAll(DECLARACION)) nombres.push(m[1]!)
  for (const m of texto.matchAll(LISTA)) {
    for (const parte of m[1]!.split(',')) {
      const nombre = parte.trim().split(/\s+as\s+/).pop()?.trim()
      if (nombre && /^[A-Za-z_$][\w$]*$/.test(nombre)) nombres.push(nombre)
    }
  }
  const porDefecto = POR_DEFECTO.exec(texto)
  if (porDefecto?.[1]) nombres.push(porDefecto[1])
  return nombres
}

const muertas: string[] = []
for (const fichero of repositorio('src')) {
  const nombres = exportados(readFileSync(fichero, 'utf8'))
  if (!nombres.length) continue
  const otros = DEL_REPO.filter((f) => f !== fichero).map((f) => readFileSync(f, 'utf8'))
  for (const nombre of nombres) {
    const uso = new RegExp(`(?<![\\w$])${nombre.replace(/\$/g, '\\$')}(?![\\w$])`)
    if (!otros.some((texto) => uso.test(texto))) muertas.push(`${fichero}: ${nombre}`)
  }
}

for (const muerta of muertas.sort()) process.stdout.write(`${muerta}\n`)
process.exitCode = muertas.length ? 1 : 0
