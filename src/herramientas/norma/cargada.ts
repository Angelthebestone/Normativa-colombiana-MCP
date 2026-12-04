import { leerRef } from '../../fuentes/normas/registro.ts'
import type { Lectura } from '../../fuentes/normas/tipos.ts'
import * as suin from '../../fuentes/suin/index.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { refATexto, type Hallazgo, type Identidad, type Ref } from '../../nucleo/norma/consulta.ts'
import { segmentar, type Documento } from '../../nucleo/norma/documento.ts'
import { conservar, type Tope } from '../../nucleo/cache/memoria.ts'
import { esNumeracionNacional, identidadDeTitulo } from '../../nucleo/norma/identidad.ts'
import { aplanar } from '../../nucleo/parse/texto.ts'

export type Cargada = {
  readonly lectura: Lectura
  readonly documento: Documento
  readonly fuente: string
  readonly identidad?: Identidad
  readonly vigencia?: string
  readonly estado?: string | undefined
}

// Medido: Decreto 1625/2016 ocupa 3,3 M caracteres.
// Medido el 2026-12-04: el Código de Comercio son 2,09 M de caracteres y 2,24 MB de heap ya sin el
// HTML que colgaba del título; 32 entradas así son 72 MB, y del tamaño del Decreto 1625 unos 112 MB.
// 8 M de caracteres acotan la caché en ≈8,6 MB. El Map en inserción hace de LRU.
const MAXIMO = 32
const MAXIMO_CARACTERES = 8_000_000
const TOPE: Tope<Cargada> = {
  entradas: MAXIMO,
  porPeso: { maximo: MAXIMO_CARACTERES, medir: (c) => c.lectura.texto.length },
}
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

// Medido el 2026-12-04: `titulo` y `url` son SlicedString de la página; así retienen su HTML (~2,3 MB).
const aplanarLectura = (l: Lectura): Lectura => ({ ...l, titulo: aplanar(l.titulo), url: aplanar(l.url) })

// Con la identidad del buscador, la ficha de SUIN sale a la vez que el texto: son dominios distintos y el ritmo es por dominio.
async function descargar(ref: Ref, pista: Identidad | undefined): Promise<Cargada> {
  const [{ lectura: leida, fuente }, adelantada] = await Promise.all([
    leerRef(ref),
    tieneFichaSuin(ref, pista) ? vigenciaSuin(pista) : undefined,
  ])
  const lectura = aplanarLectura(leida)
  const identidad = identidadDeTitulo(lectura.titulo)
  const vigencia = adelantada ?? (tieneFichaSuin(ref, identidad) ? await vigenciaSuin(identidad) : undefined)
  return {
    lectura,
    documento: segmentar(lectura.texto),
    fuente: fuente.nombre,
    ...(identidad ? { identidad } : {}),
    ...(vigencia ? { vigencia } : {}),
  }
}

export async function cargarNorma(ref: Ref, hallazgo: Hallazgo | undefined): Promise<Cargada> {
  const clave = refATexto(ref)
  const previa = guardadas.get(clave) ?? (await descargar(ref, hallazgo?.identidad))
  const estado = hallazgo?.estado === undefined ? previa.estado : aplanar(hallazgo.estado)
  return conservar(guardadas, clave, { ...previa, estado }, TOPE)
}
