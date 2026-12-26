import { enCascada, type Cascada } from '../../fuentes/normas/cascada.ts'
import { refATexto, type ConsultaNorma } from '../../nucleo/norma/consulta.ts'
import { recortado } from '../../nucleo/parse/texto.ts'
import { enLineas } from './pedido.ts'

const RESUMEN_MAXIMO = 400

// El disyuntor explica cada vez cuándo se abrió: para quien consulta basta saber que la fuente no respondió.
const sinRepetirElDisyuntor = (fallo: string): string => fallo.replace(/^([^(]+) \(.*\bdegradada\b.*\)$/s, '$1 (no responde; reintenta en unos minutos)')

/** Qué fuentes se consultaron, cuáles no tenían nada y cuáles fallaron. */
export const recorrido = (r: Cascada): string =>
  enLineas(
    r.fuente && `Fuente: ${r.fuente}`,
    r.sinResultado.length > 0 && `Consultadas sin resultado: ${r.sinResultado.join(', ')}`,
    r.fallos.length > 0 && `No se pudo consultar: ${r.fallos.map(sinRepetirElDisyuntor).join('; ')}`,
    ...r.notas,
  )

function sugerencia(c: ConsultaNorma): string {
  const pasos = [c.anio && 'otro año', c.tipo && 'sin tipo', c.palabras && 'otras palabras o menos', !c.institucion && 'indicando institucion'].filter(Boolean)
  if (!pasos.length) return ''
  return ` Prueba con ${pasos.length > 1 ? `${pasos.slice(0, -1).join(', ')} o ${pasos.at(-1)}` : pasos[0]}.`
}

export async function escribirListado(consulta: ConsultaNorma, limite: number, aviso: string): Promise<string> {
  const r = await enCascada(consulta, limite)
  const cabecera = `${aviso && `${aviso}\n\n`}`
  if (!r.hallazgos.length) {
    return `${cabecera}No encontré normas para ${JSON.stringify(consulta)}.\n${recorrido(r)}\n\nEsto no prueba que la norma no exista.${sugerencia(consulta)}`
  }
  const lineas = r.hallazgos.map((h) => enLineas(`- ${h.titulo}`, h.resumen && `  ${recortado(h.resumen, RESUMEN_MAXIMO)}`, h.estado && `  Estado: ${h.estado}`, `  ref: ${refATexto(h.ref)}`, !refATexto(h.ref).endsWith(h.url) && `  ${h.url}`))
  return `${cabecera}${recorrido(r)}\n\n${lineas.join('\n')}\n\nPara leer una: norma con su ref.`
}
