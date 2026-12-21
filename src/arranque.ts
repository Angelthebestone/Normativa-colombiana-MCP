import { leerDominios } from './nucleo/dominios/controles.ts'
import { mensajeDe } from './nucleo/registro.ts'
import { leerFuentes } from './nucleo/respuesta/alcance.ts'

try {
  leerFuentes()
  leerDominios()
} catch (e) {
  process.stderr.write(`normativa-colombia no arranca: ${mensajeDe(e)}\n`)
  process.exit(1)
}
