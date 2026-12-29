import { z } from 'zod'
import { BUSQUEDA_EMPRESA, FICHA_EMPRESA, PORTALES_EMPRESA } from '../../fuentes/empresa/catalogo.ts'
import { buscarEnDominio, leerDeDominio, type SiFalta } from '../../nucleo/dominios/consulta.ts'
import { avisoNitSinCeros, baseDeNit, digitoDeVerificacion, dvEscrito, nitDe } from '../../nucleo/dominios/nit.ts'
import { abrirRef, exigirModo, paginacionDe, portalesDe } from '../../nucleo/dominios/pedido.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { estricto, textoNoVacio } from '../../nucleo/parse/normalizar.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/contenido.ts'

export const TITULO = 'Consultar empresas en registros públicos'

export const DESCRIPCION =
  'Busca empresas colombianas por nombre y arma su ficha por NIT con lo que publica cada fuente oficial: identidad, estado, domicilio e información financiera. nombre lista (con limite y pagina) y cada resultado trae ref; nit o ref leen la ficha, con una sección por fuente. Con fuente: marcas y patentes (sipi_*) o comercio exterior (dian_comercio). Si dos fuentes difieren se muestran ambas. No calcula solvencia ni certifica existencia; los contratos estatales van en contratacion. Más en guia://empresa.'

export const schema = estricto({
  nombre: textoNoVacio('nombre').optional().describe('Razón social o parte de ella: lista empresas'),
  nit: textoNoVacio('nit').optional().describe('NIT, con o sin puntos y dígito de verificación ("900.123.456-7"): lee la ficha'),
  ref: textoNoVacio('ref').optional().describe('ref de un resultado: lee su ficha'),
  fuente: textoNoVacio('fuente').optional().describe('Una fuente (guia://empresa); sipi_* y dian_* solo si se piden'),
  anio: z.coerce.number().int().optional().describe('Año, solo dian_comercio'),
  limite: z.coerce.number().int().optional().describe('Empresas por página (1-10, defecto 5). Solo búsqueda'),
  pagina: z.coerce.number().int().optional().describe('Página (1 o más, defecto 1). Solo búsqueda'),
})

export type Parametros = z.infer<typeof schema>

export const GUIA = `# Guía de uso de \`empresa\`

## Modos
- **Búsqueda** (\`nombre\`): lista empresas con NIT, fuente, enlace y \`ref\`. Admite \`fuente\`, \`limite\` (1-10, defecto 5, se reparte entre las fuentes) y \`pagina\`.
- **Ficha** (\`nit\` o \`ref\`): una sección por fuente. Admite \`fuente\`. Las fuentes que se leen solo por NIT exigen el de una persona jurídica.
- \`nombre\`, \`nit\` y \`ref\` se excluyen. \`limite\` y \`pagina\` solo valen en búsqueda.

## NIT
Con o sin puntos, espacios y dígito de verificación (\`"860.005.224-6"\` o \`"860005224"\`). Los portales se consultan sin el dígito; si el escrito no coincide con el calculado, la ficha lo avisa.

## Fuentes
- \`confecamaras\`: registro mercantil (RUES) publicado en datos.gov.co: razón social, estado de la matrícula, cámara de comercio, organización jurídica, CIIU y fechas. No publica domicilio. Es una copia periódica, no el certificado de la cámara.
- \`siis\`: Supersociedades: domicilio, estado ante la entidad (inspección, vigilancia, control, cancelada…) y activo, pasivo, patrimonio, ingresos y ganancia del último corte, en miles de pesos, con el año anterior.
- \`supersoc_estados\`: activo, pasivo, patrimonio, ingresos y ganancia de cada corte reportado a Supersociedades desde 2015 (datos.gov.co), en miles de pesos; si no reporta NIIF, las 10.000 empresas más grandes. Solo por NIT de sociedad. Si la ficha general recorta la serie, \`fuente="supersoc_estados"\` la trae entera.
- \`supersoc_insolvencia\`: reorganizaciones, liquidaciones y otros procesos que SIIS asocia a la sociedad, con etapa y fechas. No es el estado del expediente; la Baranda Virtual, que trae los autos, exige captcha y no se consulta. Solo por NIT.
- \`dian_comercio\`: importaciones y exportaciones de cada sociedad en el año pedido (valor, peso, declaraciones y subpartidas). Solo con \`fuente="dian_comercio"\` y \`anio\`; admite \`nombre\` o \`nit\`. Sin \`anio\`, el error dice los años que publica la DIAN.
- \`sipi_marcas\`, \`sipi_patentes\`, \`sipi_disenos\`: propiedad industrial de la SIC, solo si se nombran en \`fuente\`. Con \`nit\`, lo del titular (total y los 25 primeros, lo más reciente antes); con \`nombre\`, lo que lleva esas palabras en la denominación o el título. Los titulares que pueden ser personas naturales no se muestran.
- No están: la consulta en línea de rues.org.co (no entrega su aplicación a un cliente que no sea navegador) ni SIMEV de la Superfinanciera (exige una clave de acceso). Emisores y entidades vigiladas pueden no salir en \`siis\`.

## Cómo leer la ficha
- Las dos fuentes van en secciones separadas; si difieren en la razón social, el estado o el domicilio se avisa sin decidir cuál vale.
- «Estado» del registro mercantil y «Estado ante Supersociedades» son cosas distintas.
- Una fuente vacía, caída o apagada se dice por su nombre; un vacío no prueba que la empresa no exista.
- No calcula indicadores ni opina sobre solvencia, riesgo o cumplimiento; que no salgan procesos no significa que no los haya.
- No consulta personas naturales, representantes ni socios.

## Ejemplos
- \`{"nombre":"Bavaria","limite":4}\`
- \`{"nit":"860.005.224-6"}\`
- \`{"nit":"860005224","fuente":"siis"}\`
- \`{"ref":"siis:860005224:<control>"}\` tal como la devuelve la búsqueda

Contratos estatales: herramienta \`contratacion\` con \`contratista\` y el NIT.
`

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
  const avisoDv = calculado !== undefined && calculado !== dv ? `el dígito de verificación calculado para ${id} es ${calculado}, no ${dv}; se consultó sin dígito` : undefined
  const avisos = [avisoNitSinCeros(nit ?? '', escrito), avisoDv].filter(Boolean)
  const aviso = avisos.length ? ` (aviso: ${avisos.join('; ')})` : ''
  return { id, titulo: `Empresa con NIT ${escrito}${aviso}`, portales: FICHA_EMPRESA }
}

export async function escribir(p: Parametros, siFalta: SiFalta = 'avisar'): Promise<string> {
  const selectores = (['nombre', 'nit', 'ref'] as const).filter((k) => p[k] !== undefined)
  exigir(selectores.length === 1, `Pide exactamente uno de nombre, nit o ref${selectores.length ? ` (llegaron ${selectores.join(' y ')})` : ''}. ${MODOS} No se consultó ningún portal.`)
  const conAnio = p.fuente?.trim().toLowerCase() === 'dian_comercio' || p.ref?.startsWith('dian_comercio:')
  exigir(p.anio === undefined || conAnio, `"anio" solo aplica con fuente="dian_comercio". No se consultó ningún portal.`)
  if (p.nombre === undefined) {
    exigirModo(p, ['limite', 'pagina'], 'ficha', MODOS)
    const { id, titulo, portales } = empresaPedida(p)
    return leerDeDominio({ portales: portalesPedidos(p.fuente, portales), id, extra: { anio: p.anio }, titulo, sobreVacio: SOBRE_VACIO, advertencia: ADVERTENCIA, comparables: COMPARABLES, siFalta })
  }
  // Una letra suelta casaría con casi todo el registro; los puntos se ignoran para admitir siglas como «S.A.S.».
  exigir(/[\p{L}\p{N}]{2}/u.test(p.nombre.replace(/\./g, '')), `"nombre" necesita al menos dos letras o cifras seguidas y llegó «${p.nombre}». No se consultó ningún portal.`)
  const paginacion = paginacionDe(p, 5)
  return buscarEnDominio({ ...paginacion, portales: portalesPedidos(p.fuente, BUSQUEDA_EMPRESA), filtro: { nombre: p.nombre, anio: p.anio }, filtros: `nombre que contiene «${p.nombre}»${p.anio === undefined ? '' : `; año ${p.anio}`}; limite ${paginacion.limite}`, sobreVacio: SOBRE_VACIO, advertencia: ADVERTENCIA })
}
