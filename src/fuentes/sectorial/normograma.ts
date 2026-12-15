import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { exigirAnio } from '../../nucleo/fecha.ts'
import { listaJson } from '../../nucleo/parse/json.ts'
import { filtrarPorTipo } from '../../nucleo/norma/identidad.ts'
import { limpiarTermino, sinTildes } from '../../nucleo/parse/texto.ts'
import { pedir } from '../../nucleo/http/index.ts'
import { regulador, type ActoSectorial, type Adaptador, type ModoLectura, type OpcionesSectorial, type ResultadoSectorial } from './adaptador.ts'
import { enPaginas, recorteDe } from './listado.ts'

const SIN_RESULTADOS = 'No se encontraron resultados.'

function filtrarSoloEntidad<T extends { tipo: string }>(items: T[], tipos: string[]): T[] {
  return items.filter((x) => tipos.includes(x.tipo))
}

function actosDe(datos: Hit[], docsBase: string, url: string): ActoSectorial[] {
  return datos.map((h) => ({
    tipo: h.tipo?.trim() || 'Sin clasificar',
    numero: h.numero?.trim() ?? '',
    anio: h.year?.trim() ?? '',
    // El buscador no da día ni mes: solo el año. Se dice en la advertencia.
    fecha: h.year?.trim() ?? '',
    epigrafe: (h.epigrafe ?? h.nombre ?? '').trim(),
    url: h.link ? new URL(h.link, docsBase).toString() : url,
  }))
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

type ConfigNormograma = {
  id: string
  nombre: string
  sector: string
  portal: string
  tiposDocumento: string[]
  advertencia: string
  apiBase: string
  docsBase: string
  soportaAnio: boolean
  lectura?: ModoLectura
  cobertura?: string
  limitaciones?: string
  areas?: readonly string[]
  canario?: string
}

function construirConsulta(texto: string | undefined, anio: string | undefined, soportaAnio: boolean): string {
  const partes: string[] = []
  const t = texto ? sinTildes(limpiarTermino(texto)).trim() : ''
  if (t) partes.push(t)
  if (anio) {
    exigirAnio(anio)
    if (soportaAnio) partes.push(`(year contains (${anio}~~${anio}))`)
  }
  return partes.join(' AND ')
}

export function adaptadorNormograma(cfg: ConfigNormograma): Adaptador {
  const buscar = async (opts: OpcionesSectorial): Promise<ResultadoSectorial> => {
    const consulta = construirConsulta(opts.texto, opts.anio, cfg.soportaAnio)
    if (!consulta) {
      throw new ArgumentoInvalidoError(
        `${cfg.nombre} no permite listar sin palabras: indica palabras o numero para consultar su normograma.`,
      )
    }

    const url = `${cfg.apiBase}Buscar.ashx?&texto=${encodeURIComponent(consulta)}`
    const r = await pedir(url, 40_000)
    if (r.status !== 200) throw new Error(`El buscador del normograma del ${cfg.nombre} respondió ${r.status}.`)

    const cuerpo = r.cuerpo.trim()
    if (cuerpo === SIN_RESULTADOS) return { items: [], total: 0, url }

    const datos = listaJson<Hit>(cuerpo, `la respuesta del buscador del normograma del ${cfg.nombre}`)
    const todos = actosDe(datos, cfg.docsBase, url)

    // Se filtra la lista entera antes de paginar para que el total refleje solo_entidad y el tipo.
    const filtrados = opts.solo_entidad === true ? filtrarSoloEntidad(todos, cfg.tiposDocumento) : todos
    const delTipo = filtrarPorTipo(filtrados, opts.tipo)
    const nota =
      opts.solo_entidad === true
        ? `solo_entidad=true: se filtraron los actos a los tipos propios de la entidad (${cfg.tiposDocumento.join(', ')}).`
        : undefined
    return {
      items: enPaginas(delTipo, recorteDe(opts)),
      total: delTipo.length,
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
    ...(cfg.lectura ? { lectura: cfg.lectura } : {}),
    ...(cfg.cobertura ? { cobertura: cfg.cobertura } : {}),
    ...(cfg.limitaciones ? { limitaciones: cfg.limitaciones } : {}),
    ...(cfg.areas ? { areas: cfg.areas } : {}),
    ...(cfg.canario ? { canario: cfg.canario } : {}),
    buscar,
  })
}
