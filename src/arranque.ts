// Primer import de index.ts: valida FUENTES y DOMINIOS antes que los módulos que proyectan enums y oculta el bundle en stderr.
import { leerDominios } from './nucleo/dominios/controles.ts'
import { leerFuentes } from './nucleo/respuesta/alcance.ts'

try {
  leerFuentes()
  leerDominios()
} catch (e) {
  process.stderr.write(`normativa-colombia no arranca: ${(e as Error).message}\n`)
  process.exit(1)
}
