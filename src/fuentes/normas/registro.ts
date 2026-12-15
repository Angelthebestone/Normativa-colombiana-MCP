import type { Ref } from '../../nucleo/norma/consulta.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import '../sectorial/registro.ts'
import * as sectorial from '../sectorial/adaptador.ts'
import { ANH, ANLA, deSectorial, UPME } from './actos.ts'
import { ANCP } from './ancp.ts'
import { CNE } from './cne.ts'
import { CNDJ } from './cndj.ts'
import { ICBF } from './icbf.ts'
import { INPEC } from './inpec.ts'
import { SIC_ACTOS } from './sic_actos.ts'
import { SIC_GACETA } from './sic_gaceta.ts'
import { GESTOR } from './gestor.ts'
import { MINCIT } from './mincit.ts'
import { MINENERGIA } from './minenergia.ts'
import { CREG, DIAN } from './normogramas.ts'
import { SUIN } from './suin.ts'
import { SENADO } from './senado.ts'
import type { FuenteNorma, Lectura } from './tipos.ts'

export const GENERALES: ReadonlyArray<FuenteNorma> = [GESTOR, SUIN]

// Última parada de una norma con número y sin institución: el Gestor no tiene el Decreto 1165/2019, el 2147/2016 ni la Ley 915/2004 y la
// DIAN sí (medido el 2026-12-06). Solo se pide si las generales no la dieron, y con la consulta por número y año, que pesa 449 B.
export const RESPALDOS: ReadonlyArray<FuenteNorma> = [DIAN]

// Las fuentes con lector propio no pueden salir del registro sectorial, que solo conoce el adaptador genérico.
const PROPIAS: ReadonlyMap<string, FuenteNorma> = new Map<string, FuenteNorma>([
  ['creg', CREG],
  ['dian', DIAN],
  ['upme', UPME],
  ['anh', ANH],
  ['anla', ANLA],
])

const CON_LECTOR_PROPIO: ReadonlyArray<readonly [string, FuenteNorma]> = [
  // La ficha del portal es la única que trae el Estado y el PDF: el lector genérico no los alcanza.
  ['minenergia', MINENERGIA],
  // El enlace de descarga redirige a /mincit_files: el lector genérico no sigue esa redirección.
  ['mincit', MINCIT],
  // Lee el contenido limpio desde WP REST API en vez de extraer la barra de botones del HTML.
  ['ancp', ANCP],
  // Sigue el enlace de descarga (.docx / .pdf) dentro de la ficha del Normograma ICBF.
  ['icbf', ICBF],
  // Lee descargas PhocaDownload (?download=...) del CNE como PDF directamente.
  ['cne', CNE],
  // Lee rutas Liferay /documents/d/... de la CNDJ como PDF directamente.
  ['cndj', CNDJ],
  // Sigue el enlace de descarga /documents/ desde la ficha Liferay view_file del INPEC.
  ['inpec', INPEC],
  // Colecciones parlamentarias y códigos en secretariasenado.gov.co (misma clave `senado`).
  ['senado', SENADO],
  // Actos y sanciones desde buscadoractos.sic.gov.co (texto completo directo de ES).
  ['sic_actos', SIC_ACTOS],
  // Ediciones Excel de la Gaceta de la Propiedad Industrial (SIPI).
  ['sic_gaceta', SIC_GACETA],
]

const IDS_CON_LECTOR_PROPIO: ReadonlySet<string> = new Set(CON_LECTOR_PROPIO.map(([id]) => id))

const delRegistro = (): Array<[string, FuenteNorma]> =>
  // Un adaptador no puede pisar una fuente con lector propio: la precedencia es de la tabla, no del orden.
  sectorial
    .adaptadores()
    .filter((a) => !PROPIAS.has(a.id) && !IDS_CON_LECTOR_PROPIO.has(a.id))
    .map((a): [string, FuenteNorma] => [a.id, deSectorial(a)])

export const POR_INSTITUCION: ReadonlyMap<string, FuenteNorma> = new Map<string, FuenteNorma>([
  ...PROPIAS,
  ...delRegistro(),
  ...CON_LECTOR_PROPIO,
])

function fuenteDeRef(ref: Ref): FuenteNorma {
  switch (ref.fuente) {
    case 'gestor':
    case 'gestor_anexo':
      return GESTOR
    case 'suin':
      return SUIN
    case 'creg':
      return CREG
    case 'dian':
      return DIAN
    case 'senado':
      return SENADO
    case 'sectorial': {
      const f = POR_INSTITUCION.get(ref.entidad)
      if (!f) throw new Error(`No hay una fuente "${ref.entidad}". Instituciones: ${[...POR_INSTITUCION.keys()].join(', ')}.`)
      return f
    }
    default: {
      const imposible: never = ref
      return imposible
    }
  }
}

export function claveDeRef(ref: Ref): string {
  return fuenteDeRef(ref).clave
}

export async function leerRef(ref: Ref): Promise<{ lectura: Lectura; fuente: FuenteNorma }> {
  const fuente = fuenteDeRef(ref)
  if (!activa(fuente.clave)) throw new Error(avisoApagada(fuente.clave))
  if (!fuente.leer) throw new Error(`${fuente.nombre} no publica texto legible.`)
  return { lectura: await fuente.leer(ref), fuente }
}
