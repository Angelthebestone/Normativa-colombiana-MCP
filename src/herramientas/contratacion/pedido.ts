/** Modos inferidos de `contratacion`: búsqueda o ficha, decididos y validados antes de salir a la red. */
import { filtroDeIdentidad } from '../../nucleo/dominios/nit.ts'
import { decodificarRef } from '../../nucleo/dominios/referencia.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { SECOP, type FiltroContratos } from '../../fuentes/contratacion/catalogo.ts'
import { LIMITE_MAXIMO, LIMITE_POR_DEFECTO, PAGINA_MAXIMA, type Parametros } from './esquema.ts'

export type Pedido =
  | { readonly clase: 'busqueda'; readonly filtro: FiltroContratos }
  | { readonly clase: 'ficha'; readonly id: string; readonly detallado: boolean }

const DE_BUSQUEDA = ['palabras', 'entidad', 'contratista', 'desde', 'hasta', 'limite', 'pagina'] as const
const EJEMPLO_BUSQUEDA = '{entidad:"Municipio de Bucaramanga", desde:"2024-01-01", limite:5}'
const MODOS =
  'Búsqueda: palabras, entidad o contratista (al menos uno), con desde, hasta, limite y pagina. ' +
  'Ficha: ref, tal como la devuelve un listado, con detallado opcional (true amplía con SECOP II original).'
const LARGO_MAXIMO_PALABRAS = 200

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

function busqueda(p: Parametros): Pedido {
  // `detallado` es solo de ficha: rechazarlo en búsqueda (incluso false) evita que se ignore en silencio.
  if (p.detallado !== undefined) {
    throw new ArgumentoInvalidoError(
      `«detallado» solo aplica a la lectura de una ficha con ref; en modo búsqueda no se acepta, ni siquiera en false. ` +
        `Quita detallado para buscar, o abre una ficha con su ref y detallado:true para ampliarla con el expediente original de SECOP II. ` +
        `No se consultó ningún portal.`,
    )
  }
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
  return { clase: 'busqueda', filtro }
}

function ficha(ref: string, p: Parametros): Pedido {
  const sobran = DE_BUSQUEDA.filter((k) => p[k] !== undefined)
  if (sobran.length) {
    throw new ArgumentoInvalidoError(
      `Con ref se lee la ficha de un contrato y no aplica «${sobran.join('», «')}». ${MODOS} ` +
        'Quita esos parámetros, o quita ref para buscar. No se consultó ningún portal.',
    )
  }
  // La herramienta solo se registra cuando SECOP está activa (FUENTES); por eso la ref solo puede ser `secop`.
  const r = decodificarRef(ref, {
    dominio: 'contratacion',
    fuentes: new Map([[SECOP.descriptor.clave, SECOP.esId]]),
    ejemplo: `${SECOP.descriptor.clave}:${SECOP.ejemploId}:<control>`,
  })
  // Ausente o false dan la ficha base de datos.gov.co; solo true activa la capa ampliada del expediente original.
  return { clase: 'ficha', id: r.id, detallado: p.detallado === true }
}

/** @example pedidoDe({ entidad: '890.201.222-0', limite: 5 }) // búsqueda por NIT */
export function pedidoDe(p: Parametros): Pedido {
  return p.ref !== undefined ? ficha(p.ref, p) : busqueda(p)
}
