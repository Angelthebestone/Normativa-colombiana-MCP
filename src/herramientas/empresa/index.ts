import { BUSQUEDA_EMPRESA, FICHA_EMPRESA, PORTALES_EMPRESA } from '../../fuentes/empresa/catalogo.ts'
import { buscarEnDominio, leerDeDominio } from '../../nucleo/dominios/consulta.ts'
import { baseDeNit, digitoDeVerificacion, dvEscrito, nitDe } from '../../nucleo/dominios/nit.ts'
import { abrirRef, exigirModo, paginacionDe, portalesDe } from '../../nucleo/dominios/pedido.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import type { Parametros } from './esquema.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'
export { TITULO, DESCRIPCION, schema } from './esquema.ts'
export { GUIA } from './guia.ts'

const MODOS = 'Búsqueda: nombre, con fuente, limite y pagina. Ficha: nit o ref, con fuente.'
const ADVERTENCIA = 'Datos tal como los publica cada fuente. No es un certificado de existencia ni una opinión sobre solvencia o cumplimiento; verifica en el enlace oficial.'
const SOBRE_VACIO = 'Un vacío no prueba que la empresa no exista ni que esté en regla.'
const COMPARABLES = ['Razón social', 'Estado', 'Domicilio']

const portalesPedidos = (fuente: string | undefined, porDefecto: typeof PORTALES_EMPRESA): typeof PORTALES_EMPRESA =>
  fuente === undefined ? porDefecto : portalesDe(PORTALES_EMPRESA, fuente)

type Pedida = { readonly id: string; readonly titulo: string; readonly portales: typeof PORTALES_EMPRESA }

// La ref de una fuente que no va en la ficha general se lee solo en ella: su identificador puede no ser un NIT.
function deLaRef(ref: string): Pedida {
  const { portal, id } = abrirRef(ref, 'empresa', PORTALES_EMPRESA)
  if (FICHA_EMPRESA.includes(portal)) return { id, titulo: `Empresa con NIT ${id}`, portales: FICHA_EMPRESA }
  return { id, titulo: `${portal.descriptor.nombre}: ${id.replace(/^exp-/, 'expediente ')}`, portales: [portal] }
}

// El portal se consulta sin dígito de verificación, pero el título muestra el escrito y avisa si no coincide con el calculado.
function empresaPedida({ nit, ref }: Parametros): Pedida {
  if (ref !== undefined) return deLaRef(ref)
  const escrito = nitDe('nit', nit ?? '')
  const id = baseDeNit(escrito)
  const dv = dvEscrito(escrito)
  const calculado = dv === undefined ? undefined : digitoDeVerificacion(id)
  const aviso = calculado !== undefined && calculado !== dv ? ` (aviso: el dígito de verificación calculado para ${id} es ${calculado}, no ${dv}; se consultó sin dígito)` : ''
  return { id, titulo: `Empresa con NIT ${escrito}${aviso}`, portales: FICHA_EMPRESA }
}

export async function escribir(p: Parametros): Promise<string> {
  const selectores = (['nombre', 'nit', 'ref'] as const).filter((k) => p[k] !== undefined)
  exigir(selectores.length === 1, `Pide exactamente uno de nombre, nit o ref${selectores.length ? ` (llegaron ${selectores.join(' y ')})` : ''}. ${MODOS} No se consultó ningún portal.`)
  const conAnio = p.fuente?.trim().toLowerCase() === 'dian_comercio' || p.ref?.startsWith('dian_comercio:')
  exigir(p.anio === undefined || conAnio, `"anio" solo aplica con fuente="dian_comercio". No se consultó ningún portal.`)
  if (p.nombre === undefined) {
    exigirModo(p, ['limite', 'pagina'], 'ficha', MODOS)
    const { id, titulo, portales } = empresaPedida(p)
    return leerDeDominio({ portales: portalesPedidos(p.fuente, portales), id, extra: { anio: p.anio }, titulo, sobreVacio: SOBRE_VACIO, advertencia: ADVERTENCIA, comparables: COMPARABLES })
  }
  // Una letra suelta casaría con casi todo el registro; los puntos se ignoran para admitir siglas como «S.A.S.».
  exigir(/[\p{L}\p{N}]{2}/u.test(p.nombre.replace(/\./g, '')), `"nombre" necesita al menos dos letras o cifras seguidas y llegó «${p.nombre}». No se consultó ningún portal.`)
  const paginacion = paginacionDe(p, 5)
  return buscarEnDominio({ ...paginacion, portales: portalesPedidos(p.fuente, BUSQUEDA_EMPRESA), filtro: { nombre: p.nombre, anio: p.anio }, filtros: `nombre que contiene «${p.nombre}»${p.anio === undefined ? '' : `; año ${p.anio}`}; limite ${paginacion.limite}`, sobreVacio: SOBRE_VACIO, advertencia: ADVERTENCIA })
}
