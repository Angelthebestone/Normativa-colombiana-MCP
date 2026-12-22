import { avisosDeControles } from './nucleo/dominios/controles.ts'
import { mensajeDe, registrar } from './nucleo/registro.ts'

try {
  for (const aviso of avisosDeControles()) registrar({ aviso })
} catch (e) {
  process.stderr.write(`normativa-colombia no arranca: ${mensajeDe(e)}\n`)
  process.exit(1)
}
