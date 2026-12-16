/** Modos inferidos de `contratacion`: búsqueda o ficha, decididos y validados antes de salir a la red. */
import { filtroDeIdentidad } from '../../nucleo/dominios/nit.ts'
import { decodificarRef } from '../../nucleo/dominios/referencia.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { activa } from '../../nucleo/respuesta/alcance.ts'
import { FUENTES_CONTRATACION, type FiltroContratos, type FuenteContratos } from '../../fuentes/contratacion/catalogo.ts'
import { LIMITE_MAXIMO, LIMITE_POR_DEFECTO, PAGINA_MAXIMA, type Parametros } from './esquema.ts'

export type Pedido =
  | {
      readonly clase: 'busqueda'
      readonly filtro: FiltroContratos
      readonly consultadas: ReadonlyArray<FuenteContratos>
      readonly desactivadas: ReadonlyArray<FuenteContratos>
    }
  | { readonly clase: 'ficha'; readonly fuente: FuenteContratos; readonly id: string }

const DE_BUSQUEDA = ['palabras', 'entidad', 'contratista', 'desde', 'hasta', 'fuente', 'limite', 'pagina'] as const
const EJEMPLO_BUSQUEDA = '{entidad:"Municipio de Bucaramanga", desde:"2024-01-01", limite:5}'
const MODOS =
  'Búsqueda: palabras, entidad o contratista (al menos uno), con desde, hasta, fuente, limite y pagina. ' +
  'Ficha: solo ref, tal como la devuelve un listado.'
const LARGO_MAXIMO_PALABRAS = 200

const claves = (): string => [...FUENTES_CONTRATACION.keys()].join(', ')

function ejemploDeRef(): string {
  const [primera] = FUENTES_CONTRATACION.values()
  return primera ? `${primera.descriptor.clave}:${primera.ejemploId}:<control>` : 'fuente:identificador:control'
}

function fecha(campo: 'desde' | 'hasta', valor: string | undefined): string | undefined {
  if (valor === undefined) return undefined
  const limpio = valor.trim()
  // `Date.parse` desborda «2023-02-31» a marzo en vez de rechazarla: solo la ida y vuelta prueba que la fecha existe.
  const instante = Date.parse(`${limpio}T00:00:00Z`)
  const valida = /^\d{4}-\d{2}-\d{2}$/.test(limpio) && !Number.isNaN(instante) && new Date(instante).toISOString().startsWith(limpio)
  if (!valida) {
    throw new ArgumentoInvalidoError(
      `"${campo}": «${valor}» no es una fecha AAAA-MM-DD que exista (ej. "2024-01-31"). No se consultó ningún portal.`,
    )
  }
  return limpio
}

function entero(campo: 'limite' | 'pagina', valor: number | undefined, rango: readonly [number, number], defecto: number): number {
  if (valor === undefined) return defecto
  if (valor >= rango[0] && valor <= rango[1]) return valor
  const seguir = campo === 'limite' ? ` Para ver más contratos pide la página siguiente con pagina=2, 3…` : ''
  throw new ArgumentoInvalidoError(`"${campo}" admite de ${rango[0]} a ${rango[1]} y llegó ${valor}.${seguir}`)
}

function fuentesElegidas(fuente: string | undefined): ReadonlyArray<FuenteContratos> {
  if (fuente === undefined) return [...FUENTES_CONTRATACION.values()]
  const elegida = FUENTES_CONTRATACION.get(fuente.trim().toLowerCase())
  if (elegida) return [elegida]
  throw new ArgumentoInvalidoError(
    `"fuente": «${fuente}» no es una fuente de contratacion. Fuentes: ${claves()}. ` +
      `Ejemplo: {fuente:"secop", palabras:"puente peatonal"}. No se consultó ningún portal.`,
  )
}

function busqueda(p: Parametros): Pedido {
  const palabras = p.palabras?.trim()
  if (!palabras && !p.entidad?.trim() && !p.contratista?.trim()) {
    throw new ArgumentoInvalidoError(`Falta un filtro: pide palabras, entidad o contratista. ${MODOS} Ejemplo: ${EJEMPLO_BUSQUEDA}.`)
  }
  if (palabras && palabras.length > LARGO_MAXIMO_PALABRAS) {
    throw new ArgumentoInvalidoError(`"palabras" admite hasta ${LARGO_MAXIMO_PALABRAS} caracteres; acorta la consulta.`)
  }
  const desde = fecha('desde', p.desde)
  const hasta = fecha('hasta', p.hasta)
  if (desde && hasta && desde > hasta) throw new ArgumentoInvalidoError(`"desde" (${desde}) es posterior a "hasta" (${hasta}).`)
  const filtro: FiltroContratos = {
    ...(palabras ? { palabras } : {}),
    ...(p.entidad?.trim() ? { entidad: filtroDeIdentidad('entidad', p.entidad) } : {}),
    ...(p.contratista?.trim() ? { contratista: filtroDeIdentidad('contratista', p.contratista) } : {}),
    ...(desde ? { desde } : {}),
    ...(hasta ? { hasta } : {}),
    limite: entero('limite', p.limite, [1, LIMITE_MAXIMO], LIMITE_POR_DEFECTO),
    pagina: entero('pagina', p.pagina, [1, PAGINA_MAXIMA], 1),
  }
  const elegidas = fuentesElegidas(p.fuente)
  const consultadas = elegidas.filter((f) => activa(f.descriptor.clave))
  return { clase: 'busqueda', filtro, consultadas, desactivadas: elegidas.filter((f) => !consultadas.includes(f)) }
}

function ficha(ref: string, p: Parametros): Pedido {
  const sobran = DE_BUSQUEDA.filter((k) => p[k] !== undefined)
  if (sobran.length) {
    throw new ArgumentoInvalidoError(
      `Con ref se lee la ficha de un contrato y no aplica «${sobran.join('», «')}». ${MODOS} ` +
        'Quita esos parámetros, o quita ref para buscar. No se consultó ningún portal.',
    )
  }
  const activas = new Map(
    [...FUENTES_CONTRATACION.values()].filter((f) => activa(f.descriptor.clave)).map((f) => [f.descriptor.clave, f.esId] as const),
  )
  const r = decodificarRef(ref, { dominio: 'contratacion', fuentes: activas, ejemplo: ejemploDeRef() })
  const fuente = FUENTES_CONTRATACION.get(r.fuente)
  if (!fuente) throw new ArgumentoInvalidoError(`La ref nombra una fuente desconocida (${r.fuente}). Fuentes: ${claves()}.`)
  return { clase: 'ficha', fuente, id: r.id }
}

/** @example pedidoDe({ entidad: '890.201.222-0', limite: 5 }) // búsqueda por NIT */
export function pedidoDe(p: Parametros): Pedido {
  return p.ref !== undefined ? ficha(p.ref, p) : busqueda(p)
}
