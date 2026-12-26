import { BUSQUEDAS_SUELTAS, FUENTES_CONTRATACION, PORTALES_CON_FICHA, type FiltroContratos, type FuenteContratos, type PortalContratacion } from '../../fuentes/contratacion/catalogo.ts'
import { digitoDeVerificacion, esNitDeSociedad, filtroDeIdentidad, tieneFormaDeSociedad, type FiltroIdentidad } from '../../nucleo/dominios/nit.ts'
import { paginacionDe, rangoDeFechas } from '../../nucleo/dominios/pedido.ts'
import { decodificarRef } from '../../nucleo/dominios/referencia.ts'
import { ArgumentoInvalidoError, exigir } from '../../nucleo/parse/errores.ts'
import { LIMITE_POR_DEFECTO, type Parametros } from './esquema.ts'

const DE_TEXTO = ['modalidad', 'tipo', 'estado', 'departamento'] as const
const DE_VALOR = ['valor_min', 'valor_max'] as const
const DE_BUSQUEDA = ['palabras', 'entidad', 'contratista', 'fuente', 'desde', 'hasta', ...DE_VALOR, ...DE_TEXTO, 'limite', 'pagina'] as const
const MODOS =
  'Búsqueda: palabras, entidad o contratista (al menos uno), con desde, hasta, limite y pagina. Ficha: ref, tal como la devuelve un listado, con detallado opcional (true amplía con SECOP II original y admite pagina para sus documentos).'
const LARGO_MAXIMO_PALABRAS = 200
const LARGO_MAXIMO_TEXTO = 80
// Un billón de billones de pesos: por encima, el número se escribiría en notación exponencial.
const VALOR_MAXIMO = 1e15

function textoDeFiltro(campo: (typeof DE_TEXTO)[number], valor: string | undefined): string | undefined {
  if (valor === undefined) return undefined
  exigir(/[\p{L}\p{N}]/u.test(valor) && valor.length <= LARGO_MAXIMO_TEXTO, `"${campo}": escribe entre 1 y ${LARGO_MAXIMO_TEXTO} caracteres con letras, o quita el parámetro. No se consultó ningún portal.`)
  return valor.trim()
}

function valores(p: Parametros): Pick<FiltroContratos, 'valorMin' | 'valorMax'> {
  const [valorMin, valorMax] = DE_VALOR.map((campo) => {
    const v = p[campo]
    exigir(v === undefined || (v >= 0 && v <= VALOR_MAXIMO), `"${campo}" admite de 0 a ${VALOR_MAXIMO} pesos. No se consultó ningún portal.`)
    return v
  })
  exigir(valorMin === undefined || valorMax === undefined || valorMin <= valorMax, `"valor_min" (${valorMin}) es mayor que "valor_max" (${valorMax}). No se consultó ningún portal.`)
  return { valorMin, valorMax }
}

// El número de una persona natural es su cédula: no sirve para buscar sus contratos, multas ni ofertas.
function contratistaDe(valor: string): FiltroIdentidad {
  const f = filtroDeIdentidad('contratista', valor)
  if (f.clase === 'nombre' || esNitDeSociedad(f.nit)) return f
  const conDigito = tieneFormaDeSociedad(f.nit) ? ` Si es una sociedad, escríbelo con su dígito de verificación: "${f.nit}-${digitoDeVerificacion(f.nit)}".` : ''
  throw new ArgumentoInvalidoError(`"contratista": por número solo se busca el NIT de una sociedad y «${valor}» puede ser una cédula.${conDigito} Una persona natural se busca por nombre. No se consultó ningún portal.`)
}

const porClave = (clave: string): FuenteContratos | undefined => FUENTES_CONTRATACION.find((f) => f.descriptor.clave === clave)

export type Destino = { readonly fuente: FuenteContratos } | { readonly suelta: string; readonly portales: ReadonlyArray<PortalContratacion> }

/** Qué se busca: la plataforma pedida (sin pedir ninguna, SECOP II) o los portales de una búsqueda suelta. */
export function destinoDe(pedida: string | undefined): Destino {
  if (pedida === undefined) return { fuente: FUENTES_CONTRATACION[0] }
  const clave = pedida.trim().toLowerCase()
  const fuente = porClave(clave)
  if (fuente) return { fuente }
  const portales = BUSQUEDAS_SUELTAS.get(clave)
  exigir(portales, `"fuente" no admite «${pedida}»; usa secop (SECOP II), secop_i (SECOP I), ${[...BUSQUEDAS_SUELTAS.keys()].join(', ')}. No se consultó ningún portal.`)
  return { suelta: clave, portales }
}

export function filtroDe(p: Parametros, suelta = false): FiltroContratos {
  exigir(
    p.detallado === undefined,
    '«detallado» solo aplica a la lectura de una ficha con ref; en modo búsqueda no se acepta, ni siquiera en false. Quita detallado para buscar, o abre una ficha con su ref y detallado:true para ampliarla con el expediente original de SECOP II. No se consultó ningún portal.',
  )
  const { palabras, entidad, contratista } = p
  const extra = [...DE_VALOR, ...DE_TEXTO].some((k) => p[k] !== undefined)
  const porFecha = suelta && (p.desde !== undefined || p.hasta !== undefined)
  exigir(palabras || entidad || contratista || extra || porFecha, `Falta un filtro: pide palabras, entidad o contratista${suelta ? ', o solo un rango con desde y hasta' : ''}. ${suelta ? '' : `${MODOS} `}Ejemplo: {entidad:"Municipio de Bucaramanga", desde:"2024-01-01", limite:5}.`)
  exigir(!palabras || palabras.length <= LARGO_MAXIMO_PALABRAS, `"palabras" admite hasta ${LARGO_MAXIMO_PALABRAS} caracteres; acorta la consulta.`)
  const { desde, hasta } = rangoDeFechas(p)
  return {
    palabras,
    entidad: entidad ? filtroDeIdentidad('entidad', entidad) : undefined,
    contratista: contratista ? contratistaDe(contratista) : undefined,
    desde,
    hasta,
    ...valores(p),
    modalidad: textoDeFiltro('modalidad', p.modalidad),
    tipo: textoDeFiltro('tipo', p.tipo),
    estado: textoDeFiltro('estado', p.estado),
    departamento: textoDeFiltro('departamento', p.departamento),
    ...paginacionDe(p, LIMITE_POR_DEFECTO, { limite: ' Para ver más contratos pide la página siguiente con pagina=2, 3…', pagina: '' }),
  }
}

export type Ficha = { readonly fuente: FuenteContratos; readonly id: string } | { readonly portal: PortalContratacion; readonly id: string }

export function fichaPedida(ref: string, p: Parametros): Ficha {
  const sobran = DE_BUSQUEDA.filter((k) => p[k] !== undefined && !(k === 'pagina' && p.detallado))
  exigir(!sobran.length, `Con ref se lee la ficha de un contrato y no aplica «${sobran.join('», «')}». ${MODOS} Quita esos parámetros, o quita ref para buscar. No se consultó ningún portal.`)
  const [{ descriptor, ejemploId }] = FUENTES_CONTRATACION
  const conFicha = [...FUENTES_CONTRATACION.map((f) => [f.descriptor.clave, f.esId] as const), ...PORTALES_CON_FICHA.map((x) => [x.descriptor.clave, x.esId] as const)]
  const { fuente: clave, id } = decodificarRef(ref, { dominio: 'contratacion', fuentes: new Map(conFicha), ejemplo: `${descriptor.clave}:${ejemploId}:<control>` })
  const fuente = porClave(clave)
  if (fuente) return { fuente, id }
  exigir(!p.detallado, '«detallado» amplía solo fichas de contratos: quítalo para leer el plan. No se consultó ningún portal.')
  return { portal: PORTALES_CON_FICHA.find((x) => x.descriptor.clave === clave)!, id }
}
