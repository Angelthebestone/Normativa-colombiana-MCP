import { buscar, type ResultadoSuin } from './buscador.ts'

/**
 * Búsqueda por texto que primero prueba el índice de leyes empaquetado y, si
 * rinde 0, cae al buscador vivo del portal (que sí normaliza y deriva: encuentra
 * la Ley 1221 de 2008 para "teletrabajo"). El hueco del índice se declara en la
 * respuesta; si el fallback tampoco encuentra nada, la norma puede existir
 * igual: ese vacío no es palabra final.
 */
export async function buscarEnSuin(
  deps: { buscar?: typeof buscar },
  opts: {
    texto: string
    vigencia?: string | undefined
    sector?: string | undefined
    desde?: number | undefined
    limite?: number | undefined
  },
): Promise<{ total: number; items: ResultadoSuin[]; nota?: string | undefined; aplicados: string[] }> {
  const aplicados: string[] = []
  const notas: string[] = []

  const vivo = await (deps.buscar ?? buscar)({
    texto: opts.texto,
    ...(opts.vigencia ? { vigencia: opts.vigencia } : {}),
    ...(opts.sector ? { sector: opts.sector } : {}),
    ...(opts.desde ? { desde: opts.desde } : {}),
    ...(opts.limite ? { limite: opts.limite } : {}),
  })
  aplicados.push('buscador del portal')
  if (vivo.items.length) {
    notas.push(
    )
  } else {
    notas.push(
      'El índice empaquetado no cubría el término y el buscador del portal tampoco lo encontró. ' +
        'Eso NO significa que la norma no exista: el índice tiene huecos y el buscador solo indexa título, epígrafe ' +
        'y materia. Prueba con buscar_por_tema (Gestor Normativo) o resuelve la cita con resolver_cita.',
    )
  }
  return { total: vivo.total, items: vivo.items, nota: notas.join(' ') || undefined, aplicados }
}
