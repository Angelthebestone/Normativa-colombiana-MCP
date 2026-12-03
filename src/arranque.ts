// Primer import de index.ts: valida FUENTES antes que los módulos que proyectan enums sobre ella
// y evita que Node vuelque el bundle minificado al stderr.
import { leerFuentes } from './nucleo/alcance.ts'

try {
  leerFuentes()
} catch (e) {
  process.stderr.write(`normativa-colombia no arranca: ${(e as Error).message}\n`)
  process.exit(1)
}
