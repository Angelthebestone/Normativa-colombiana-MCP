import * as corte from '../../fuentes/jurisprudencia/corte/index.ts'
import { exigir } from '../../nucleo/parse/errores.ts'

export function tiposDe(valor: string): corte.TipoProvidencia[] {
  const partes = valor.split(/[,\s]+/).filter(Boolean)
  exigir(partes.length, '«tipo» necesita al menos un tipo de la Constitucional: C, T, SU o A (o tutela, constitucionalidad, unificacion, auto).')
  const tipos = partes.map((parte) => {
    const tipo = corte.tipoDe(parte)
    exigir(tipo, `«tipo» no reconoce «${parte}». En la Constitucional usa C, T, SU o A, o sus nombres (tutela, constitucionalidad, unificacion, auto).`)
    return tipo
  })
  return [...new Set(tipos)]
}

export function numeroDeSentencia(valor: string): string {
  const numero = valor.trim()
  exigir(/^\d{1,4}$/.test(numero), `«numero» de una sentencia es solo el número («337», «099»): recibí «${valor}». La cita completa se pide con tipo, numero y anio: tipo="C", numero="337", anio="2011".`)
  return String(Number(numero)).padStart(3, '0')
}
