import { SECOP, type FiltroContratos } from '../../fuentes/contratacion/catalogo.ts'
import { filtroDeIdentidad } from '../../nucleo/dominios/nit.ts'
import { decodificarRef } from '../../nucleo/dominios/referencia.ts'
import { esFechaIso } from '../../nucleo/fecha.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { LIMITE_MAXIMO, LIMITE_POR_DEFECTO, PAGINA_MAXIMA, type Parametros } from './esquema.ts'

const DE_BUSQUEDA = ['palabras', 'entidad', 'contratista', 'desde', 'hasta', 'limite', 'pagina'] as const
const MODOS =
  'Búsqueda: palabras, entidad o contratista (al menos uno), con desde, hasta, limite y pagina. Ficha: ref, tal como la devuelve un listado, con detallado opcional (true amplía con SECOP II original).'
const LARGO_MAXIMO_PALABRAS = 200

function fecha(campo: 'desde' | 'hasta', valor: string | undefined): string | undefined {
  const limpio = valor?.trim()
  exigir(limpio === undefined || esFechaIso(limpio), `"${campo}": «${valor}» no es una fecha AAAA-MM-DD que exista (ej. "2024-01-31"). No se consultó ningún portal.`)
  return limpio
}

function entero(campo: 'limite' | 'pagina', valor: number, maximo: number): number {
  const seguir = campo === 'limite' ? ' Para ver más contratos pide la página siguiente con pagina=2, 3…' : ''
  exigir(valor >= 1 && valor <= maximo, `"${campo}" admite de 1 a ${maximo} y llegó ${valor}.${seguir}`)
  return valor
}

export function filtroDe(p: Parametros): FiltroContratos {
  exigir(
    p.detallado === undefined,
    '«detallado» solo aplica a la lectura de una ficha con ref; en modo búsqueda no se acepta, ni siquiera en false. Quita detallado para buscar, o abre una ficha con su ref y detallado:true para ampliarla con el expediente original de SECOP II. No se consultó ningún portal.',
  )
  const { palabras, entidad, contratista } = p
  exigir(palabras || entidad || contratista, `Falta un filtro: pide palabras, entidad o contratista. ${MODOS} Ejemplo: {entidad:"Municipio de Bucaramanga", desde:"2024-01-01", limite:5}.`)
  exigir(!palabras || palabras.length <= LARGO_MAXIMO_PALABRAS, `"palabras" admite hasta ${LARGO_MAXIMO_PALABRAS} caracteres; acorta la consulta.`)
  const desde = fecha('desde', p.desde)
  const hasta = fecha('hasta', p.hasta)
  exigir(!desde || !hasta || desde <= hasta, `"desde" (${desde}) es posterior a "hasta" (${hasta}).`)
  return {
    palabras,
    entidad: entidad ? filtroDeIdentidad('entidad', entidad) : undefined,
    contratista: contratista ? filtroDeIdentidad('contratista', contratista) : undefined,
    desde,
    hasta,
    limite: entero('limite', p.limite ?? LIMITE_POR_DEFECTO, LIMITE_MAXIMO),
    pagina: entero('pagina', p.pagina ?? 1, PAGINA_MAXIMA),
  }
}

export function idDeFicha(ref: string, p: Parametros): string {
  const sobran = DE_BUSQUEDA.filter((k) => p[k] !== undefined)
  exigir(!sobran.length, `Con ref se lee la ficha de un contrato y no aplica «${sobran.join('», «')}». ${MODOS} Quita esos parámetros, o quita ref para buscar. No se consultó ningún portal.`)
  const { clave } = SECOP.descriptor
  return decodificarRef(ref, { dominio: 'contratacion', fuentes: new Map([[clave, SECOP.esId]]), ejemplo: `${clave}:${SECOP.ejemploId}:<control>` }).id
}
