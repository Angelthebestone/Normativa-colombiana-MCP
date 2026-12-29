import { enCascada } from '../../fuentes/normas/cascada.ts'
import type { ConsultaNorma, Hallazgo, Ref } from '../../nucleo/norma/fuente.ts'
import { refATexto } from '../../nucleo/norma/fuente.ts'

const CANDIDATAS = 10

/** Si pidieron el Senado con tipo, número y año, se lee de allí; si no, se dice y se sigue por la cascada. */
export async function destinoSenadoPedido<T>(
  consulta: ConsultaNorma,
  avisos: ReadonlyArray<string>,
  cargar: (ref: Ref, hallazgo: Hallazgo | undefined, avisos: ReadonlyArray<string>) => Promise<T>,
  nombre: (consulta: ConsultaNorma) => string,
): Promise<{ readonly norma: T } | { readonly vacio: string } | undefined> {
  if (consulta.institucion !== 'senado' || !consulta.numero || !consulta.anio) return undefined
  if (!/^(?:ley|decreto)$/i.test(consulta.tipo ?? 'ley')) return undefined
  const archivo = `${(consulta.tipo ?? 'ley').toLowerCase()}_${consulta.numero.padStart(4, '0')}_${consulta.anio}`
  try {
    return { norma: await cargar({ fuente: 'senado', archivo }, undefined, avisos) }
  } catch (e) {
    const r = await enCascada({ ...consulta, institucion: undefined }, CANDIDATAS)
    const unicas = [...new Map(r.hallazgos.map((h) => [refATexto(h.ref), h])).values()]
    const [primera] = unicas
    const porque = e instanceof Error ? e.message : 'el Senado no respondió'
    if (!primera) return { vacio: `Pediste senado; no se pudo leer ${archivo} (${porque}).\nNo encontré ${nombre(consulta)}.` }
    const fuente = primera.ref.fuente === 'gestor' ? 'el Gestor' : primera.ref.fuente
    return { norma: await cargar(primera.ref, primera, [`Pediste senado; se leyó de ${fuente} porque ${porque}.`, ...avisos]) }
  }
}
