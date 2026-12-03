/**
 * Las normas ya leídas y partidas, por ref. Buscar dentro de una norma o pedir
 * el trozo siguiente no vuelve a salir a la red.
 */
import { leerRef } from '../../fuentes/normas/registro.ts'
import type { Lectura } from '../../fuentes/normas/tipos.ts'
import * as suin from '../../fuentes/suin/index.ts'
import { activa, avisoApagada } from '../../nucleo/alcance.ts'
import { refATexto, type Identidad, type Ref } from '../../nucleo/consulta.ts'
import { segmentar, type Documento } from '../../nucleo/documento.ts'
import { esNumeracionNacional, identidadDeTitulo } from '../../nucleo/identidad.ts'

export type Cargada = {
  readonly lectura: Lectura
  readonly documento: Documento
  readonly fuente: string
  readonly identidad?: Identidad
  /** El estado que publica la ficha de SUIN, o por qué no consta. */
  readonly vigencia?: string
  /** El estado con que la listó la búsqueda (la compilación de la CREG no está en el documento). */
  readonly estado?: string | undefined
}

/** 32 normas segmentadas: la mayor medida (Decreto 1625 de 2016) ocupa 3,3 millones de caracteres. */
const MAXIMO = 32
// Estado deliberado de proceso; el orden de inserción del Map hace de LRU.
const guardadas = new Map<string, Cargada>()

/**
 * El Gestor no publica vigencia; la ficha de SUIN sí. Solo para numeración
 * nacional: una resolución con el mismo número y año puede ser de otra entidad.
 */
async function vigenciaSuin(i: Identidad): Promise<string> {
  if (!activa('suin')) return `Estado de vigencia: ${avisoApagada('suin')}`
  const f = await suin.ficha(i.tipo, i.numero, i.anio)
  if (f.ok) {
    return `Estado de vigencia según SUIN-Juriscol (ficha consultada hoy): ${f.ficha.estado || 'SUIN no publica el estado de esta norma'} — ${f.ficha.url}`
  }
  return f.razon === 'no-consta'
    ? 'Estado de vigencia: no consta (SUIN-Juriscol no tiene ficha de esta norma). No concluyas que rige ni que está derogada.'
    : `Estado de vigencia: no consta; SUIN-Juriscol no respondió (${f.detalle}). No es que la norma carezca de estado.`
}

const tieneFichaSuin = (ref: Ref, i: Identidad | undefined): i is Identidad =>
  ref.fuente === 'gestor' && i !== undefined && esNumeracionNacional(i.tipo) && !i.tipo.startsWith('constitucion')

async function descargar(ref: Ref): Promise<Cargada> {
  const { lectura, fuente } = await leerRef(ref)
  const identidad = identidadDeTitulo(lectura.titulo)
  return {
    lectura,
    documento: segmentar(lectura.texto),
    fuente: fuente.nombre,
    ...(identidad ? { identidad } : {}),
    ...(tieneFichaSuin(ref, identidad) ? { vigencia: await vigenciaSuin(identidad) } : {}),
  }
}

export async function cargarNorma(ref: Ref, estado: string | undefined): Promise<Cargada> {
  const clave = refATexto(ref)
  const previa = guardadas.get(clave) ?? (await descargar(ref))
  const cargada: Cargada = { ...previa, estado: estado ?? previa.estado }
  guardadas.delete(clave)
  guardadas.set(clave, cargada)
  const masVieja = guardadas.keys().next().value
  if (guardadas.size > MAXIMO && masVieja !== undefined) guardadas.delete(masVieja)
  return cargada
}
