import { PORTALES_PERSONA, type FiltroPersona } from '../../fuentes/persona/catalogo.ts'
import { buscarEnDominio, leerDeDominio } from '../../nucleo/dominios/consulta.ts'
import { abrirRef, exigirModo, LIMITE_MAXIMO, paginacionDe, portalesDe } from '../../nucleo/dominios/pedido.ts'
import { ArgumentoInvalidoError, exigir } from '../../nucleo/parse/errores.ts'
import type { Parametros } from './esquema.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'
export { TITULO, DESCRIPCION, schema } from './esquema.ts'
export { GUIA } from './guia.ts'

const MODOS = 'Búsqueda: nombre o registro, con profesion, fuente, limite y pagina. Ficha: solo ref. Este dominio no consulta documentos de identidad, antecedentes ni solvencia.'
const ADVERTENCIA =
  'Pueden ser homónimos: dos registros con el mismo nombre no prueban que sean la misma persona; compara los datos en el enlace oficial de cada uno. Una fuente cubre solo su ámbito y no encontrar nada no prueba ausencia de sanciones, procesos o antecedentes. No se evalúa idoneidad ni solvencia.'
const SOBRE_VACIO = 'Un vacío no prueba que la persona no exista, que no esté registrada ni que no tenga sanciones.'

const REF_INVALIDA = 'La ref no es válida en persona: usa una tal como la devuelve un listado de persona, sin editarla (fuente:identificador:control, ej. sirna:100000:204395). No se consultó ningún portal.'

// El rechazo común cita la ref, y aquí puede venir escrito un nombre o una cédula.
function abrir(ref: string): ReturnType<typeof abrirRef<FiltroPersona, undefined>> {
  try {
    return abrirRef(ref, 'persona', PORTALES_PERSONA)
  } catch (e) {
    throw e instanceof ArgumentoInvalidoError ? new ArgumentoInvalidoError(REF_INVALIDA) : e
  }
}

export async function escribir(p: Parametros): Promise<string> {
  if (p.ref !== undefined) {
    exigirModo(p, ['nombre', 'registro', 'profesion', 'fuente', 'limite', 'pagina'], 'ficha', MODOS)
    const { portal, id } = abrir(p.ref)
    return leerDeDominio({ portales: [portal], id, extra: undefined, titulo: 'Registro público de una persona', sobreVacio: SOBRE_VACIO, advertencia: ADVERTENCIA })
  }
  const { nombre, registro, profesion } = p
  exigir(nombre || registro, `Falta nombre o registro. ${MODOS} No se consultó ningún portal.`)
  exigir(nombre === undefined || /\p{L}{2}/u.test(nombre), `"nombre" necesita al menos dos letras seguidas y llegó «${nombre}». No se consultó ningún portal.`)
  const paginacion = paginacionDe(p, LIMITE_MAXIMO)
  const filtros = [nombre && `nombre «${nombre}»`, registro && `registro «${registro}»`, profesion && `profesión «${profesion}»`, `limite ${paginacion.limite}`].filter(Boolean).join('; ')
  return buscarEnDominio({ ...paginacion, portales: portalesDe(PORTALES_PERSONA, p.fuente), filtro: { nombre, registro, profesion }, filtros, sobreVacio: SOBRE_VACIO, advertencia: ADVERTENCIA })
}
