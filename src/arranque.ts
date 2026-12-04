// Primer import de index.ts: valida FUENTES antes que los módulos que proyectan enums y oculta el bundle en stderr.
import { leerFuentes } from './nucleo/respuesta/alcance.ts'

try {
  leerFuentes()
} catch (e) {
  process.stderr.write(`normativa-colombia no arranca: ${(e as Error).message}\n`)
  process.exit(1)
}
