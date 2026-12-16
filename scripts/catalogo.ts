/**
 * Valida el catálogo único de fuentes sin arrancar el servidor ni tocar la red: claves repetidas,
 * campos vacíos, capacidades vacías, acceso no público y claves que FUENTES no sabe activar.
 * Uso: `node scripts/catalogo.ts` (lo corre `npm run check`).
 */
import { CLAVES_REGISTRADAS, DESCRIPTORES } from '../src/catalogo.ts'
import { erroresDeCatalogo } from '../src/nucleo/dominios/catalogo.ts'

const errores = erroresDeCatalogo(DESCRIPTORES, CLAVES_REGISTRADAS)
const porDominio = new Map<string, number>()
for (const d of DESCRIPTORES) porDominio.set(d.dominio, (porDominio.get(d.dominio) ?? 0) + 1)
process.stdout.write(
  `catálogo: ${DESCRIPTORES.length} fuentes (${[...porDominio].map(([d, n]) => `${d} ${n}`).join(', ')})\n`,
)
for (const e of errores) process.stderr.write(`ERROR catálogo: ${e}\n`)
if (errores.length) process.exitCode = 1
