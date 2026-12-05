import * as suin from '../../fuentes/suin/index.ts'
import type { Identidad } from '../../nucleo/norma/consulta.ts'
import { esNumeracionNacional } from '../../nucleo/norma/identidad.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'

const NO_CONSTA = 'No lo concluyas como que ninguna providencia la ha afectado: SUIN anota lo que anota.'
const LECTURA = 'Para el texto de una, búscala con jurisprudencia por su tipo, número y año.'

/**
 * Las providencias que SUIN-Juriscol registra sobre la norma: la lista de
 * afectaciones por jurisprudencia de su ficha. Se pregunta por la ficha y no por
 * el buscador porque la relación la publica la ficha de ESTA norma; una búsqueda
 * por palabras traería providencias que solo la mencionan.
 *
 * Nada de esto afirma vigencia: es lo que el índice de SUIN anota, copiado.
 */
export async function providenciasSobre(identidad: Identidad | undefined): Promise<string> {
  if (!activa('suin')) return `Providencias en SUIN-Juriscol: ${avisoApagada('suin')}`
  if (!identidad) {
    return (
      'Providencias en SUIN-Juriscol: no se consultó porque el título de esta norma no declara tipo, número y ' +
      'año, y SUIN indexa por esos tres campos.'
    )
  }
  if (!esNumeracionNacional(identidad.tipo)) {
    return (
      `Providencias en SUIN-Juriscol: no se consultó. SUIN busca por la numeración nacional y esta norma es un(a) ` +
      `«${identidad.tipo}», que se numera por entidad.`
    )
  }
  const f = await suin.ficha(identidad.tipo, identidad.numero, identidad.anio)
  if (!f.ok) {
    return f.razon === 'no-consta'
      ? 'Providencias en SUIN-Juriscol: no consta. SUIN no tiene ficha de esta norma, así que no publica qué ' +
          `providencias registra. ${NO_CONSTA}`
      : `Providencias en SUIN-Juriscol: no consta; SUIN no respondió (${f.detalle}). No es que la norma no ` +
          'tenga jurisprudencia.'
  }
  const d = await suin.documento(f.ficha.id)
  if (!d) {
    return (
      `Providencias en SUIN-Juriscol: SUIN tiene ficha de esta norma (${f.ficha.url}) pero no publica su ` +
      `documento, así que no consta qué providencias registra. ${NO_CONSTA}`
    )
  }
  if (!d.jurisprudencia.length) {
    return (
      `Providencias en SUIN-Juriscol: no registra ninguna en la ficha de esta norma (${d.url}). ${NO_CONSTA}`
    )
  }
  const lineas = d.jurisprudencia.map((a) => {
    const por = a.por || '(sin identificar en el portal)'
    const donde = a.articulo ? ` (${a.articulo})` : ''
    return `- ${por}${donde}: ${a.accion || 'efecto no publicado'}`
  })
  return (
    `Providencias que SUIN-Juriscol registra sobre esta norma (${d.jurisprudencia.length}, de su ficha en ` +
    `${d.url}):\n${lineas.join('\n')}\n\n` +
    `Es lo que el índice de SUIN anota como afectación de la norma, copiado tal cual; no se deduce vigencia. ${LECTURA}`
  )
}
