import { CREG } from '../creg/index.ts'
import { DIAN } from '../dian/index.ts'
import { GESTOR } from '../gestor/index.ts'
import type { ActoSectorial, Adaptador } from '../sectorial/adaptador.ts'
import { ADAPTADORES } from '../sectorial/registro.ts'
import { SENADO } from '../senado/index.ts'
import { SUIN } from '../suin/index.ts'
import { leerActo } from '../../nucleo/documento/lectura.ts'
import { type Hallazgo, type Ref, type FuenteNorma, type Lectura, refDe } from '../../nucleo/norma/fuente.ts'
import { filtrarPorTipo, normalizarNumero, normalizarTipo, presentarTipo } from '../../nucleo/norma/identidad.ts'
import { LecturaBloqueadaError } from '../../nucleo/parse/errores.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'

export { listarEureka, temaAnlaDe, TEMAS_ANLA, type EntradaAnla, type SeccionAnla } from '../sectorial/portales/energia.ts'

const CUANTOS_CON_NUMERO = 50

function hallazgo(entidad: string, emisor: string, a: ActoSectorial): Hallazgo {
  const rotulo = a.titulo ?? [presentarTipo(a.tipo), a.numero, a.anio ? `de ${a.anio}` : ''].filter(Boolean).join(' ')
  return {
    ref: { fuente: 'sectorial', entidad, url: a.url },
    titulo: `${rotulo} — ${a.emisor ?? emisor}`,
    resumen: a.epigrafe,
    url: a.url,
    emisor,
    identidad: a.numero && a.anio ? { tipo: normalizarTipo(a.tipo), numero: normalizarNumero(a.numero), anio: a.anio } : undefined,
    anio: a.anio || undefined,
  }
}

/** Un regulador del registro sectorial como fuente de la cascada de normas. */
function deSectorial(a: Adaptador): FuenteNorma {
  const nombre = a.emisor ?? a.nombre
  return {
    clave: a.id,
    nombre,
    sola: a.sola,
    async buscar(c, pedidos) {
      const limite = c.numero && !a.limiteExacto ? CUANTOS_CON_NUMERO : pedidos
      const r = await a.buscar({ texto: c.numero ?? c.palabras, numero: c.numero, anio: c.anio, tipo: c.tipo, limite })
      const actos = filtrarPorTipo(r.items, c.tipo)
      const utiles = actos.some((x) => !c.anio || !x.anio || x.anio === c.anio)
      const hayMas = !c.numero && utiles && (r.total ?? 0) > r.items.length && actos.length === r.items.length && !r.nota?.includes('se muestran')
      const recorte = hayMas ? `Coinciden ${r.total}; se muestran ${r.items.length}. ${r.items.length < CUANTOS_CON_NUMERO ? 'Sube limite para ver más' : 'Afina las palabras, el tipo o el año'}.` : ''
      return {
        hallazgos: actos.filter((x) => x.url).map((x) => hallazgo(a.id, nombre, x)),
        cobertura: a.notaDeBusqueda ?? ('advertencia' in a ? a.advertencia : a.cobertura),
        limitaciones: 'limitaciones' in a && !a.notaDeBusqueda ? a.limitaciones : undefined,
        nota: [r.nota, recorte].filter(Boolean).join(' ') || undefined,
      }
    },
    async leer(ref) {
      const { url } = refDe(ref, 'sectorial')
      if (a.bloqueada) {
        const { razon, sugerencia } = a.bloqueada
        throw new LecturaBloqueadaError(`${a.nombre} bloquea la lectura automática de sus documentos: ${razon} Abre el enlace oficial en el navegador: ${url}. ${sugerencia}`)
      }
      return a.leer ? a.leer(url) : leerActo({ nombre, dominios: a.dominios }, url)
    },
  }
}

export const GENERALES: ReadonlyArray<FuenteNorma> = [GESTOR, SUIN]
export const RESPALDOS: ReadonlyArray<FuenteNorma> = [DIAN]

export const POR_INSTITUCION: ReadonlyMap<string, FuenteNorma> = new Map([
  ['creg', CREG],
  ['dian', DIAN],
  ...ADAPTADORES.map((a) => [a.id, deSectorial(a)] as const),
  ['senado', SENADO],
])

const POR_REF: Readonly<Record<Exclude<Ref['fuente'], 'sectorial'>, FuenteNorma>> = { gestor: GESTOR, gestor_anexo: GESTOR, suin: SUIN, creg: CREG, dian: DIAN, senado: SENADO }

export function fuenteDeRef(ref: Ref): FuenteNorma {
  if (ref.fuente !== 'sectorial') return POR_REF[ref.fuente]
  const f = POR_INSTITUCION.get(ref.entidad)
  if (!f) throw new Error(`No hay una fuente "${ref.entidad}". Instituciones: ${[...POR_INSTITUCION.keys()].join(', ')}.`)
  return f
}

const FUNCION_PUBLICA = 'https://www.funcionpublica.gov.co'

/** Desde dónde se admite bajar el fichero de un documento: solo el Gestor y los sectoriales publican uno por enlace. */
export function dominiosDeRef(ref: Ref): ReadonlyArray<string> {
  if (ref.fuente !== 'sectorial') return [FUNCION_PUBLICA]
  return ADAPTADORES.find((a) => a.id === ref.entidad)?.dominios ?? []
}

export async function leerRef(ref: Ref): Promise<{ lectura: Lectura; fuente: FuenteNorma }> {
  const fuente = fuenteDeRef(ref)
  if (!activa(fuente.clave)) throw new Error(avisoApagada(fuente.clave, fuente.nombre))
  return { lectura: await fuente.leer(ref), fuente }
}
