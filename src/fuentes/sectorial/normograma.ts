/**
 * Motor de los normogramas de Avance Jurídico: el mismo backend `Buscar.ashx`
 * que sirven el INVIMA, el MEN y la Supersalud. Comparten respuesta JSON,
 * aviso literal de «sin resultados», mapeo a `ActoSectorial` y clausulado de
 * año; lo único propio de cada portal es la base de la API, la de los
 * documentos y si acepta el filtro por año.
 */
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { limpiarTermino, sinTildes } from '../../nucleo/parse/texto.ts'
import { pedir } from '../../nucleo/http.ts'
import { regulador, type Adaptador, type OpcionesSectorial, type ResultadoSectorial } from '../sectorial.ts'
import { enPaginas, recorteDe } from './listado.ts'

const SIN_RESULTADOS = 'No se encontraron resultados.'

/** Con `solo_entidad=true` se recorta a los tipos propios de la entidad. Exportada para testear sin red. */
export function filtrarSoloEntidad<T extends { tipo: string }>(items: T[], tipos: string[]): T[] {
  return items.filter((x) => tipos.includes(x.tipo))
}

type Hit = {
  nombre?: string
  link?: string
  entidad?: string
  epigrafe?: string
  tipo?: string
  year?: string
  numero?: string
}

export type ConfigNormograma = {
  id: string
  nombre: string
  sector: string
  portal: string
  tiposDocumento: string[]
  advertencia: string
  /** Base de la API `Buscar.ashx` (p.ej. `https://normograma.info/prueba-invima/buscador/`). */
  apiBase: string
  /** Base de los documentos, para resolver `link` relativos. */
  docsBase: string
  /** Si el motor acepta el filtro por año (`(year contains (2024~~2024))`). */
  soportaAnio: boolean
}

/** La consulta del motor: texto sin tildes y, si el portal lo acepta, el año como clausulado Lucene. */
function construirConsulta(texto: string | undefined, anio: string | undefined, soportaAnio: boolean): string {
  const partes: string[] = []
  const t = texto ? sinTildes(limpiarTermino(texto)).trim() : ''
  if (t) partes.push(t)
  if (anio) {
    if (!/^\d{4}$/.test(anio)) throw new Error(`Año inválido: "${anio}". Usa cuatro dígitos, p.ej. "2024".`)
    if (soportaAnio) partes.push(`(year contains (${anio}~~${anio}))`)
  }
  return partes.join(' AND ')
}

/** Monta el adaptador completo para un normograma de Avance Jurídico. */
export function adaptadorNormograma(cfg: ConfigNormograma): Adaptador {
  const buscar = async (opts: OpcionesSectorial): Promise<ResultadoSectorial> => {
    const consulta = construirConsulta(opts.texto, opts.anio, cfg.soportaAnio)
    if (!consulta) throw new Error(`Indica un texto${cfg.soportaAnio ? ' o un año' : ''} para buscar en el normograma del ${cfg.nombre}.`)

    const url = `${cfg.apiBase}Buscar.ashx?&texto=${encodeURIComponent(consulta)}`
    const r = await pedir(url, 40_000)
    if (r.status !== 200) throw new Error(`El buscador del normograma del ${cfg.nombre} respondió ${r.status}.`)

    const cuerpo = r.cuerpo.trim()
    if (cuerpo === SIN_RESULTADOS) return { items: [], total: 0, url }

    let datos: Hit[]
    try {
      datos = JSON.parse(cuerpo) as Hit[]
    } catch {
      throw new CanarioError(`el buscador del normograma del ${cfg.nombre} no devolvió JSON ni el aviso de "sin resultados"`)
    }
    if (!Array.isArray(datos)) throw new CanarioError(`el buscador del normograma del ${cfg.nombre} devolvió JSON que no es una lista`)

    const todos = datos.map((h) => ({
      tipo: h.tipo?.trim() || 'Sin clasificar',
      numero: h.numero?.trim() ?? '',
      anio: h.year?.trim() ?? '',
      // El buscador no da día ni mes: solo el año. Se dice en la advertencia.
      fecha: h.year?.trim() ?? '',
      epigrafe: (h.epigrafe ?? h.nombre ?? '').trim(),
      url: h.link ? new URL(h.link, cfg.docsBase).toString() : url,
    }))

    // El normograma mezcla la compilación completa del sector (leyes, decretos
    // de otros ministerios, sentencias); con solo_entidad se recorta a los tipos
    // propios. Se filtra la lista ENTERA antes de paginar: filtrar la página la
    // dejaba corta y el total habría dicho el tamaño de la página.
    const filtrados = opts.solo_entidad === true ? filtrarSoloEntidad(todos, cfg.tiposDocumento) : todos
    const nota =
      opts.solo_entidad === true
        ? `solo_entidad=true: se filtraron los actos a los tipos propios de la entidad (${cfg.tiposDocumento.join(', ')}).`
        : undefined
    return {
      items: enPaginas(filtrados, recorteDe(opts)),
      total: filtrados.length,
      url,
      ...(nota ? { nota } : {}),
    }
  }

  return regulador({
    id: cfg.id,
    nombre: cfg.nombre,
    sector: cfg.sector,
    portal: cfg.portal,
    tiposDocumento: cfg.tiposDocumento,
    advertencia: cfg.advertencia,
    buscar,
  })
}
