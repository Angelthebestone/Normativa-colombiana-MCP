import type { Lectura } from '../../nucleo/norma/fuente.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'
import { leerUrl } from '../../nucleo/url.ts'

export type ActoSectorial = {
  readonly tipo: string
  readonly numero: string
  readonly anio: string
  readonly fecha: string
  readonly epigrafe: string
  readonly url: string
  readonly titulo?: string
}

export type ResultadoSectorial = { readonly items: ReadonlyArray<ActoSectorial>; readonly total?: number; readonly nota?: string }

export type OpcionesSectorial = { readonly texto?: string; readonly numero?: string; readonly anio?: string; readonly tipo?: string; readonly limite: number }

type Bloqueo = { readonly razon: string; readonly sugerencia: string }

type Textos = { readonly cobertura: string; readonly limitaciones: string } | { readonly cobertura: string; readonly advertencia: string }

export type Metadatos = Textos & {
  readonly id: string
  readonly nombre: string
  readonly emisor?: string
  readonly notaDeBusqueda?: string
  readonly portal: string
  readonly dominiosDocumento?: ReadonlyArray<string>
  readonly bloqueada?: Bloqueo
  readonly limiteExacto?: true
  // No es una versión de la norma (ficha, gaceta, aviso): se consulta sin el Gestor ni SUIN.
  readonly sola?: true
  leer?(url: string): Promise<Lectura>
}

export type Adaptador = Metadatos & {
  readonly dominios: ReadonlyArray<string>
  buscar(o: OpcionesSectorial): Promise<ResultadoSectorial>
}

export function regulador(f: Metadatos & Pick<Adaptador, 'buscar'>): Adaptador {
  const u = leerUrl(f.portal)
  if (u?.protocol !== 'https:') throw new Error(`El adaptador "${f.id}" declara un portal que no es una URL https: "${f.portal}".`)
  return { ...f, dominios: f.dominiosDocumento ?? [u.origin] }
}

export const esActoDePersonal = (texto: string): boolean =>
  /\b(nombramiento|encargo|provisionalidad|periodo de prueba|licencia no remunerada|vacaciones|comision de servicios|insubsistente|renuncia)\b/i.test(sinTildes(texto))
