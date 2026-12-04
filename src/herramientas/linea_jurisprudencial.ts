// Medido el 2026-09-28: la ficha pide accion=ver_modal_detalle_providencia; el buscador completo falla (2 vs 12 en C-337/11).
import { z } from 'zod'

import { estricto } from '../nucleo/normalizar.ts'
import { alcance } from '../nucleo/alcance.ts'
import * as corte from '../fuentes/jurisprudencia/corte/index.ts'

// Medido en C-055/22: el portal topa citaciones en 100.
const TOPE_PORTAL = 100

export const TITULO = 'Línea jurisprudencial: quién cita una sentencia'

export const DESCRIPCION =
  'Devuelve las providencias que la relatoría registra como CITANTES de una sentencia de la Corte ' +
  'Constitucional (el bloque "citaciones" de su ficha oficial), con tipo, fecha, tema, la ruta para ' +
  'leer_providencia y el enlace. Son citas, no una línea verificada: mencionar no es reiterar y la relación ' +
  'puede estar incompleta. Se ordenan con las SU y las C en cabeza ANTES de aplicar limite, así que un limite ' +
  'bajo deja fuera primero las T y los autos; el portal no registra más de 100 y no hay paginación. ' +
  'Úsala cuando ya tienes ' +
  'la sentencia y quieres saber quién la cita. Para encontrar sentencias sobre un tema usa ' +
  'buscar_jurisprudencia; para leer o verificar la propia sentencia citada, leer_providencia con corte="constitucional". Solo cubre la ' +
  'Corte Constitucional.'

export { ANOTACIONES } from './anotaciones.ts'

const esquema = z.object({
  sentencia: z.string().describe('Cita de la sentencia, ej. "C-337/11", "T-099/24" o "SU-371/21"'),
  limite: z.coerce.number().int().min(1).max(100).default(20).describe('Cuántas providencias citantes mostrar (hasta 100)'),
})

export const schema = estricto(esquema.shape)

type Params = z.infer<typeof esquema>

type Citaciones = Awaited<ReturnType<typeof corte.citantes>>

function ordenarCitantes(items: corte.Citacion[]): corte.Citacion[] {
  const rango = (s: string): number => (/^SU/i.test(s) ? 0 : /^C/i.test(s) ? 1 : 2)
  return [...items].sort(
    (a, b) => rango(a.sentencia) - rango(b.sentencia) || b.fecha.localeCompare(a.fecha) || a.sentencia.localeCompare(b.sentencia),
  )
}

const ADVERTENCIAS =
  'Advertencias (siempre, léelas antes de concluir):\n' +
  '- Que una providencia la mencione o la cite NO es que la reitere ni que la respete: se cita también para ' +
  'apartarse de ella, criticarla o distinguirla, y esta lista no dice qué hizo ninguna.\n' +
  '- La relación es la que mantiene la propia relatoría en su ficha; puede estar incompleta y no incluye todo lo ' +
  'que menciona la sentencia.\n' +
  '- Que una SU posterior sobre la misma materia la haya reiterado o superado NO se puede deducir de esta lista: ' +
  'hay que leer la providencia.'

function identificacion(base: corte.Providencia): string {
  return [
    `${base.sentencia} — ${base.tipo || '(sin tipo)'}, ${base.fecha || '(sin fecha)'}`,
    `Ponente(s): ${base.magistrados.length ? base.magistrados.join('; ') : '(la relatoría no los lista en la ficha)'}`,
    base.tema ? `Tema: ${base.tema.slice(0, 220)}${base.tema.length > 220 ? '…' : ''}` : '',
    base.ruta ? `ruta: ${base.ruta}` : '',
    base.url,
  ]
    .filter(Boolean)
    .join('\n')
}

function formatearLinea(base: corte.Providencia, cit: Citaciones, limite: number): string {
  const cab = identificacion(base)
  if (!cit.items.length) {
    return (
      `${cab}\n\n` +
      `La relatoría no registra providencias que la citen: su relación de citaciones está vacía (conteo del ` +
      `portal: ${cit.total}). Eso no prueba que nadie la haya mencionado, solo que su relación no lo registra.\n\n` +
      ADVERTENCIAS
    )
  }

  const mostradas = ordenarCitantes(cit.items).slice(0, limite)
  const faltan = Math.max(0, cit.total - mostradas.length)
  const recorte = faltan > 0 ? ` Quedan ${faltan}: repite con limite=${Math.min(cit.total, TOPE_PORTAL)}.` : ''
  const tope =
    cit.total >= TOPE_PORTAL ? ` El portal topa su relación en ${TOPE_PORTAL}: puede haber más citantes que no se listan.` : ''
  const recuento =
    `La relatoría registra ${cit.total} providencia(s) que la citan; se muestran ${mostradas.length}, con las SU y ` +
    `las C en cabeza y, dentro de cada grupo, la más reciente primero.${recorte}${tope}`

  const lista = mostradas
    .map((c) => {
      const tema = c.tema ? `\n  ${c.tema.slice(0, 220)}${c.tema.length > 220 ? '…' : ''}` : ''
      return `- ${c.sentencia} (${c.tipo || 'sin tipo'}, ${c.fecha || 'sin fecha'})${tema}\n  ruta: ${c.ruta || '(sin ruta en la ficha)'}\n  ${c.url}`
    })
    .join('\n')

  return (
    `${cab}\n\n${recuento}\n\n${lista}\n\n${ADVERTENCIAS}\n\n` +
    `Para leer cualquiera de ellas usa leer_providencia con corte="constitucional" y su ruta.`
  )
}

export async function escribir({ sentencia, limite }: Params): Promise<string> {
  const v = await corte.verificar(sentencia)
  if (v.estado === 'no-medido') {
    const motivo = (v.motivo ?? 'la fuente no respondió').trim()
    return (
      `${alcance([{ clave: 'corte', detalle: 'falló' }])}\n\n` +
      `No pude medir si «${sentencia}» está en la relatoría: ${motivo.endsWith('.') ? motivo : `${motivo}.`} ` +
      `Es un FALLO de la fuente, no una negativa: vuelve a intentarlo.`
    )
  }
  if (v.estado === 'no-existe' || !v.providencia) {
    return (
      `${alcance([{ clave: 'corte', detalle: `${v.sondeos.length} sondeo(s)` }])}\n\n` +
      `No encontré «${sentencia}» en la relatoría (probé: ${v.sondeos.join(', ')}). No significa que no exista: ` +
      `puede estar sin indexar o citarse de otra forma; búscala con buscar_jurisprudencia.`
    )
  }
  const base = v.providencia
  const cit = await corte.citantes(base.id)
  return `${alcance([{ clave: 'corte', detalle: `${cit.total} citante(s)` }])}\n\n${formatearLinea(base, cit, limite)}`
}
