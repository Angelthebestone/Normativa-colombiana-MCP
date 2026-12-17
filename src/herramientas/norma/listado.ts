import { enCascada, type Cascada } from '../../fuentes/normas/cascada.ts'
import { refATexto, type ConsultaNorma, type Hallazgo } from '../../nucleo/norma/consulta.ts'
import type { PedidoLista, Respuesta } from './pedido.ts'

const RESUMEN_MAXIMO = 400

export function recorrido(r: Cascada): string {
  return [
    r.fuente ? `Fuente: ${r.fuente.nombre}` : '',
    r.sinResultado.length ? `Consultadas sin resultado: ${r.sinResultado.join(', ')}` : '',
    r.fallos.length ? `No se pudo consultar: ${r.fallos.join('; ')}` : '',
    ...r.notas,
  ]
    .filter(Boolean)
    .join('\n')
}

function bloque(h: Hallazgo): string {
  const resumen = h.resumen.length > RESUMEN_MAXIMO ? `${h.resumen.slice(0, RESUMEN_MAXIMO)}…` : h.resumen
  return [
    `- ${h.titulo}`,
    resumen ? `  ${resumen}` : '',
    h.estado ? `  Estado: ${h.estado}` : '',
    `  ref: ${refATexto(h.ref)}`,
    `  ${h.url}`,
  ]
    .filter(Boolean)
    .join('\n')
}

// Solo propone cambiar lo que se pidió: «sin tipo» sin tipo o «indicando institucion» con institución confunden al agente.
function sugerencia(c: ConsultaNorma): string {
  const pasos = [
    c.anio ? 'otro año' : '',
    c.tipo ? 'sin tipo' : '',
    c.palabras ? 'otras palabras o menos' : '',
    c.institucion ? '' : 'indicando institucion',
  ].filter(Boolean)
  if (!pasos.length) return ''
  return ` Prueba con ${pasos.length > 1 ? `${pasos.slice(0, -1).join(', ')} o ${pasos.at(-1)}` : pasos[0]}.`
}

export async function escribirListado(p: PedidoLista): Promise<Respuesta> {
  const r = await enCascada(p.consulta, p.limite)
  const aviso = p.avisos.length ? `${p.avisos.join('\n')}\n\n` : ''
  if (!r.hallazgos.length) {
    return {
      clase: 'lista',
      texto:
        `${aviso}No encontré normas para ${JSON.stringify(p.consulta)}.\n${recorrido(r)}\n\n` +
        `Esto no prueba que la norma no exista.${sugerencia(p.consulta)}`,
    }
  }
  return {
    clase: 'lista',
    texto: `${aviso}${recorrido(r)}\n\n${r.hallazgos.map(bloque).join('\n')}\n\nPara leer una: norma con su ref.`,
  }
}
