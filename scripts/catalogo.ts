/**
 * Valida el catálogo de fuentes sin arrancar el servidor ni tocar la red: claves repetidas, campos vacíos y claves que
 * FUENTES no sabe activar. Uso: `node scripts/catalogo.ts` (lo corre `npm run check`).
 */
import { CLAVES_REGISTRADAS, DESCRIPTORES } from '../src/catalogo.ts'

const CAMPOS = ['clave', 'nombre', 'portal', 'cobertura', 'limitaciones'] as const

const claves = DESCRIPTORES.map((d) => d.clave)
const errores = DESCRIPTORES.flatMap((d, i) => {
  const quien = `la fuente "${d.clave.trim() || `(sin clave, ${d.nombre})`}"`
  return [
    ...(claves.indexOf(d.clave) < i ? [`${quien} está repetida`] : []),
    ...CAMPOS.filter((c) => !d[c].trim()).map((c) => `${quien} no declara ${c}`),
    ...(d.capacidades.length ? [] : [`${quien} no declara ninguna capacidad`]),
    ...(CLAVES_REGISTRADAS.has(d.clave) ? [] : [`${quien} no está en el registro de FUENTES`]),
  ]
})
const dominios = [...new Set(DESCRIPTORES.map((d) => d.dominio))].map((x) => `${x} ${DESCRIPTORES.filter((d) => d.dominio === x).length}`)
process.stdout.write(`catálogo: ${DESCRIPTORES.length} fuentes (${dominios.join(', ')})\n`)
for (const e of errores) process.stderr.write(`ERROR catálogo: ${e}\n`)
if (errores.length) process.exitCode = 1
