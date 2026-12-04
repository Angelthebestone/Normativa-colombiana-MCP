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
  readonly vigencia?: string
  readonly estado?: string | undefined
}

// Medido: Decreto 1625/2016 ocupa 3,3 M caracteres; el Map en inserción hace de LRU.
const MAXIMO = 32
const guardadas = new Map<string, Cargada>()

// Solo numeración nacional: una resolución con igual número/año puede ser de otra entidad.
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
