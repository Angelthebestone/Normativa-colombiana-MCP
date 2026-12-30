import { z } from 'zod'
import { BUSQUEDAS_SUELTAS, type Contrato, type Expediente, type FiltroContratos, type FuenteContratos, FUENTES_CONTRATACION, type PortalContratacion, PORTALES_CON_FICHA, type Relacionados, valorLegible } from '../../fuentes/contratacion/catalogo.ts'
import { buscarEnDominio, leerDeDominio, type SiFalta } from '../../nucleo/dominios/consulta.ts'
import { avisoNitSinCeros, baseDeNit, digitoDeVerificacion, dvEscrito, esNitDeSociedad, filtroDeIdentidad, type FiltroIdentidad, tieneFormaDeSociedad } from '../../nucleo/dominios/nit.ts'
import { LIMITE_MAXIMO, paginacionDe, rangoDeFechas, codificarRef, decodificarRef } from '../../nucleo/dominios/pedido.ts'
import { fechaBogota } from '../../nucleo/fecha.ts'
import { ArgumentoInvalidoError, exigir, SIN_RED } from '../../nucleo/parse/errores.ts'
import { estricto, textoNoVacio } from '../../nucleo/parse/normalizar.ts'
import { recortado } from '../../nucleo/parse/texto.ts'
import { mensajeDe } from '../../nucleo/registro.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { type Elemento, escribirFichaDeDominio, escribirListadoDeDominio, type Ficha, type ResultadoFuente, lineaDeAusentes } from '../../nucleo/respuesta/dominio.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/contenido.ts'

export const TITULO = 'Buscar contratos estatales publicados'

export const DESCRIPCION = 'Busca contratos estatales publicados en SECOP II o, con fuente:"secop_i", en SECOP I. Lee datos.gov.co y exige al menos un filtro (palabras, entidad o contratista por nombre o NIT, valor, modalidad, tipo, estado o departamento); admite desde/hasta, limite (1-10) y pagina. La ficha usa solo ref; detallado:true añade cambios, proponentes y, en SECOP II, el expediente y sus documentos. No certifica ni prueba vigencia, ejecución o estado procesal. Más en guia://contratacion.'

const LIMITE_POR_DEFECTO = 5

export const schema = estricto({
  palabras: textoNoVacio('palabras').optional().describe('Texto libre en los campos del contrato (objeto, entidad, contratista…)'),
  entidad: textoNoVacio('entidad').optional().describe('Entidad contratante por nombre o NIT ("890.201.222-0")'),
  contratista: textoNoVacio('contratista').optional().describe('Contratista por nombre o NIT'),
  fuente: textoNoVacio('fuente').optional().describe('secop (SECOP II, defecto), secop_i (la anterior), multas, proponentes o paa (plan anual). Solo búsqueda'),
  desde: z.string().optional().describe('Fecha de firma inicial, AAAA-MM-DD'),
  hasta: z.string().optional().describe('Fecha de firma final, AAAA-MM-DD'),
  valor_min: z.coerce.number().optional().describe('Valor del contrato en pesos (y valor_max)'),
  valor_max: z.coerce.number().optional(),
  modalidad: z.string().optional().describe('Texto publicado (y tipo, estado, departamento)'),
  tipo: z.string().optional(),
  estado: z.string().optional(),
  departamento: z.string().optional(),
  limite: z.coerce.number().int().optional().describe(`Contratos por página (1-${LIMITE_MAXIMO}, defecto ${LIMITE_POR_DEFECTO}). Solo búsqueda`),
  pagina: z.coerce.number().int().optional().describe('Página de resultados, o de documentos con detallado (defecto 1)'),
  ref: textoNoVacio('ref').optional().describe('ref de un resultado: lee su ficha. No se combina con filtros'),
  detallado: z.boolean().optional().describe('Solo ficha: true añade cambios, proponentes y, en SECOP II, el expediente con documentos.'),
})

export type Parametros = z.infer<typeof schema>

export const GUIA = `# Guía de uso de \`contratacion\`

Busca contratos estatales **publicados** en SECOP II (Agencia Nacional de Contratación Pública - Colombia Compra Eficiente) y lee su ficha. Hay dos capas:

- **Por defecto:** la búsqueda y la ficha leen la API pública de datos.gov.co (vista «SECOP II - Contratos Electrónicos», jbjy-vk9h): rápida y superficial, con entidad, contratista, objeto, fechas, valor, estado y enlace oficial.
- **Ampliada con \`detallado:true\` (solo ficha con \`ref\`):** consulta además la fuente original SECOP II —API OCDS oficial y ficha pública de community.secop.gov.co— y devuelve planeación, proceso, adjudicación, contrato, ejecución y pagos, y los documentos del expediente con sus rutas de descarga directa. La lista de documentos se toma primero de los conjuntos oficiales «SECOP II - Archivos Descarga Historico» de datos.gov.co (seis conjuntos, entre 2021 y 2026); si el contrato no está allí, se intenta la ficha pública.

La búsqueda siempre usa datos.gov.co: \`detallado\` no cambia sus filtros ni su semántica; la capa ampliada solo actúa en la ficha.

## Modos
- **Búsqueda** (sin \`ref\`): exige al menos un filtro: \`palabras\`, \`entidad\`, \`contratista\` o uno de los de valor, modalidad, tipo, estado y departamento.
  - \`palabras\`: texto libre sobre los campos del contrato (objeto, entidad, contratista…).
  - \`entidad\` y \`contratista\`: nombre o NIT. Un valor de solo dígitos (con puntos, espacios o guion) es un NIT: se buscan la base y la base con su dígito de verificación, porque SECOP guarda ambas formas. Un nombre necesita al menos 4 letras y casa cada palabra significativa, sin importar tildes ni orden («Municipio Bucaramanga» encuentra «MUNICIPIO DE BUCARAMANGA»).
  - \`fuente\`: \`secop\` (SECOP II, por defecto) o \`secop_i\` (SECOP I, la plataforma anterior; muchas entidades territoriales aún publican allí); las demás son búsquedas sueltas. Se consulta una plataforma por llamada: para un contrato anterior a 2017 o de un municipio, prueba también \`secop_i\`.
  - \`desde\` y \`hasta\`: fecha de firma en formato AAAA-MM-DD.
  - \`valor_min\` y \`valor_max\`: valor del contrato en pesos, sin puntos.
  - \`modalidad\`, \`tipo\` y \`estado\`: el texto publicado, sin importar tildes; basta una parte («licitación», «obra», «suspendido»). Cada plataforma escribe los suyos (en SECOP I, «Celebrado», «Liquidado»; en SECOP II, «En ejecución», «Cerrado»).
  - \`departamento\`: el nombre completo («Santander» no trae «Norte de Santander»); «Bogotá» vale en ambas plataformas.
  - \`limite\` (1-10, defecto 5) y \`pagina\` (1 o más): la respuesta dice si hay otra página y cómo pedirla.
  - \`detallado\` no aplica en búsqueda: si se pasa sin \`ref\` (incluso \`detallado:false\`), se rechaza con un error y no se consulta ningún portal. Para ampliar hay que usar \`detallado:true\` en la ficha.
- **Ficha** (\`ref\`): la ref de un resultado, tal cual. No se combina con filtros ni \`limite\`.
  - Sin \`detallado\` o con \`detallado:false\`: ficha base de datos.gov.co.
  - Con \`detallado:true\` añade además, de datos.gov.co, los proponentes del proceso y los cambios: en SECOP II, adiciones y modificaciones y suspensiones y reanudaciones; en SECOP I, las modificaciones al proceso. Hasta 15 renglones por sección, los más recientes primero; si una sección no responde, lo avisa sin tumbar la ficha. De un proponente solo sale el NIT si es de una sociedad, y los textos salen sin cédulas, correos ni teléfonos.
  - \`pagina\` recorre los documentos del expediente cuando son muchos: con \`detallado:true\`, la primera trae la ficha y los primeros; \`pagina=2\` en adelante, solo la lista completa. Cada documento sale con su id, que va en la plantilla de descarga que encabeza la lista.
  - Con \`detallado:true\`: ficha ampliada con el expediente original de SECOP II. Si la API OCDS no tiene el proceso, sale la ficha base con un aviso; si falla de otro modo, el error llega a la respuesta con su mensaje.

## Búsquedas sueltas (\`fuente\`)
No son contratos. Admiten \`desde\` y \`hasta\` solos; un filtro que el portal no publica se dice y ese portal no se consulta. De una persona natural no se muestra ni se busca el documento.
- \`multas\`: multas y sanciones registradas en SECOP I. Filtra por entidad, contratista, palabras, fecha de publicación y valor de la sanción. El listado trae todo: no hay ficha.
- \`proponentes\`: quién presentó propuesta, en SECOP II y SECOP I. Filtra por entidad (solo SECOP II), contratista (el proponente), palabras y fecha de publicación. Sin ficha. En la respuesta, los de SECOP I salen rotulados \`proponentes_i\`.
- \`paa\`: plan anual de adquisiciones, en SECOP II y SECOP I. Filtra por entidad (SECOP II solo por nombre), palabras, departamento y año (con \`desde\`/\`hasta\`); SECOP II además por estado y presupuesto (\`valor_min\`, \`valor_max\`). Con la \`ref\` lee el plan; en SECOP I, con las adquisiciones previstas. En la respuesta, los de SECOP I salen rotulados \`paa_i\`.

## SECOP I
- Lee el conjunto «SECOP Integrado» de datos.gov.co (rpmr-utcd). Un número de proceso (15-4-4116838) puede reunir varios contratos: el listado trae una fila por contrato y su \`ref\` abre esa fila, con un resumen de las demás. Una ref sin fila (de antes) muestra la primera y lo dice arriba.
- Sin expediente por API: \`detallado:true\` añade solo modificaciones y proponentes; los documentos están en el enlace del proceso.
- Por número solo halla contratistas que son persona jurídica; los demás, por nombre.

## Ejemplos
- \`{departamento:"Santander", modalidad:"licitación", tipo:"obra", valor_min:1000000000}\`
- \`{entidad:"Barrancabermeja", palabras:"acueducto", fuente:"secop_i", hasta:"2015-12-31"}\`
- \`{entidad:"Municipio de Bucaramanga", desde:"2024-01-01", limite:5}\`
- \`{entidad:"890.201.222-0", palabras:"interventoría"}\`
- \`{contratista:"Consorcio Vial", hasta:"2023-12-31"}\`
- \`{ref:"secop:CO1.PCCNTR.4433833:<control>"}\` (copia la ref de un listado: el control final delata una ref editada)
- \`{ref:"secop:CO1.PCCNTR.4433833:<control>", detallado:true}\` (ficha ampliada con expediente y documentos de SECOP II original)

## Qué devuelve
Primera línea con el modo y la fuente consultada; filtros aplicados (dice si la entidad o el contratista se filtraron por nombre o por NIT); una línea que dice resultados, vacío o fallo de SECOP; hasta \`limite\` contratos con entidad, contratista, firma, valor, estado publicado, objeto, enlace oficial y ref. La respuesta no pasa de 8.000 caracteres: si recorta, lo dice.

La ficha base trae los campos publicados por datos.gov.co y dice cuáles no publica la fuente. La ficha ampliada añade, cuando el expediente original los trae: planeación (justificación, presupuesto, CDP), proceso con sus ítems y presentación, condiciones, adjudicación, contrato (referencia, estado OCDS, fechas y valor originales), ejecución con medidas y transacciones, caracterización de la entidad y los documentos con su ruta de descarga directa. Las fechas se muestran en AAAA-MM-DD y los montos con su moneda cuando la original la indica; lo que no viene se omite, sin rellenar con ceros ni fechas supuestas.

Una persona natural se busca por nombre: por número solo se admite el NIT de una sociedad, con su dígito de verificación si hay duda.

Si los conjuntos oficiales no publican documentos y la ficha original tampoco, se indica explícitamente. Si la lista no se pudo leer (por un bloqueo HTTP o WAF del portal), el fallo se avisa en el pie como aviso de la capa ampliada y nunca se presenta como «no hay documentos»; los demás avisos del expediente también se incluyen en el pie, sin ocultarlos. Cuando la lista viene de «Archivos Descarga Historico», el aviso lo dice: son los archivos que SECOP II publicó para descarga y puede incluir documentos que ya no figuran en la ficha vigente.

## Límites de SECOP
- Los datos los publica ANCP-CCE y, en la capa ampliada, proceden también del expediente original (API OCDS y ficha pública): pueden estar incompletos o actualizarse después de la consulta. No es un certificado de contratación ni prueba el estado procesal, la vigencia o la ejecución del contrato.
- Un vacío no prueba que el contrato no exista ni que la entidad no haya contratado (la Tienda Virtual no está, y cada llamada consulta solo SECOP II o solo SECOP I).
- Los documentos del expediente se entregan como ruta de descarga: su texto no se lee aquí, porque el cortafuegos de community.secop.gov.co rechaza la descarga de un programa (HTTP 403, medido el 2026-12-30); ábrela en el navegador. La lista de «Archivos Descarga Historico» es la publicada por SECOP II en datos.gov.co y puede no coincidir con la ficha vigente.
- El valor de la capa base sale como lo publica SECOP en datos.gov.co, sin columna de moneda; la capa ampliada puede añadir la moneda del expediente original. No se muestran cédulas, contactos ni datos personales de representantes o pagadores.
- \`detallado\` es solo de ficha: en búsqueda se rechaza (incluso \`false\`) y no cambia la semántica de la búsqueda en datos.gov.co.
- Vista canónica base: «SECOP II - Contratos Electrónicos» (jbjy-vk9h); la vista «SECOP II CONTRATACION ABIERTA» (432e-zwh4) es un subconjunto y no se consulta aparte.
`;

const DE_TEXTO = ['modalidad', 'tipo', 'estado', 'departamento'] as const
const DE_VALOR = ['valor_min', 'valor_max'] as const
const DE_BUSQUEDA = ['palabras', 'entidad', 'contratista', 'fuente', 'desde', 'hasta', ...DE_VALOR, ...DE_TEXTO, 'limite', 'pagina'] as const
const MODOS =
  'Búsqueda: palabras, entidad, contratista, valor_min, valor_max, modalidad, tipo, estado o departamento (al menos uno), con desde, hasta, limite y pagina. Ficha: ref, tal como la devuelve un listado, con detallado opcional (true amplía con SECOP II original y admite pagina para sus documentos).'
const LARGO_MAXIMO_PALABRAS = 200
const LARGO_MAXIMO_TEXTO = 80
// Un billón de billones de pesos: por encima, el número se escribiría en notación exponencial.
const VALOR_MAXIMO = 1e15

function textoDeFiltro(campo: (typeof DE_TEXTO)[number], valor: string | undefined): string | undefined {
  if (valor === undefined) return undefined
  exigir(/[\p{L}\p{N}]/u.test(valor) && valor.length <= LARGO_MAXIMO_TEXTO, `"${campo}": escribe entre 1 y ${LARGO_MAXIMO_TEXTO} caracteres con letras, o quita el parámetro. ${SIN_RED}`)
  return valor.trim()
}

function valores(p: Parametros): Pick<FiltroContratos, 'valorMin' | 'valorMax'> {
  const [valorMin, valorMax] = DE_VALOR.map((campo) => {
    const v = p[campo]
    exigir(v === undefined || (v >= 0 && v <= VALOR_MAXIMO), `"${campo}" admite de 0 a ${VALOR_MAXIMO} pesos. ${SIN_RED}`)
    return v
  })
  exigir(valorMin === undefined || valorMax === undefined || valorMin <= valorMax, `"valor_min" (${valorMin}) es mayor que "valor_max" (${valorMax}). ${SIN_RED}`)
  return { valorMin, valorMax }
}

// El número de una persona natural es su cédula: no sirve para buscar sus contratos, multas ni ofertas.
function contratistaDe(valor: string): FiltroIdentidad {
  const f = filtroDeIdentidad('contratista', valor)
  if (f.clase === 'nombre' || esNitDeSociedad(f.nit)) return f
  const conDigito = tieneFormaDeSociedad(f.nit) ? ` Si es una sociedad, escríbelo con su dígito de verificación: "${f.nit}-${digitoDeVerificacion(f.nit)}".` : ''
  throw new ArgumentoInvalidoError(`"contratista": por número solo se busca el NIT de una sociedad y «${valor}» puede ser una cédula.${conDigito} Una persona natural se busca por nombre. ${SIN_RED}`)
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
  exigir(portales, `"fuente" no admite «${pedida}»; usa secop (SECOP II), secop_i (SECOP I), ${[...BUSQUEDAS_SUELTAS.keys()].join(', ')}. ${SIN_RED}`)
  return { suelta: clave, portales }
}

function filtroDe(p: Parametros, suelta = false): FiltroContratos {
  exigir(
    p.detallado === undefined,
    `«detallado» solo aplica a la lectura de una ficha con ref; en modo búsqueda no se acepta, ni siquiera en false. Quita detallado para buscar, o abre una ficha con su ref y detallado:true para ampliarla con el expediente original de SECOP II. ${SIN_RED}`,
  )
  const { palabras, entidad, contratista } = p
  const extra = [...DE_VALOR, ...DE_TEXTO].some((k) => p[k] !== undefined)
  const porFecha = suelta && (p.desde !== undefined || p.hasta !== undefined)
  exigir(
    palabras || entidad || contratista || extra || porFecha,
    `Falta un filtro: pide palabras, entidad, contratista, valor_min, valor_max, modalidad, tipo, estado o departamento${suelta ? ', o solo un rango con desde y hasta' : ' (desde y hasta solos solo valen en multas, proponentes y paa)'}. ${suelta ? '' : `${MODOS} `}Ejemplo: {entidad:"Municipio de Bucaramanga", desde:"2024-01-01", limite:5}.`,
  )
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

type FichaPedido = { readonly fuente: FuenteContratos; readonly id: string } | { readonly portal: PortalContratacion; readonly id: string }

function fichaPedida(ref: string, p: Parametros): FichaPedido {
  const sobran = DE_BUSQUEDA.filter((k) => p[k] !== undefined && !(k === 'pagina' && p.detallado))
  exigir(!sobran.length, `Con ref se lee la ficha de un contrato y no aplica «${sobran.join('», «')}». ${MODOS} Quita esos parámetros, o quita ref para buscar. ${SIN_RED}`)
  const [{ descriptor, ejemploId }] = FUENTES_CONTRATACION
  const conFicha = [...FUENTES_CONTRATACION.map((f) => [f.descriptor.clave, f.esId] as const), ...PORTALES_CON_FICHA.map((x) => [x.descriptor.clave, x.esId] as const)]
  const { fuente: clave, id } = decodificarRef(ref, { dominio: 'contratacion', fuentes: new Map(conFicha), ejemplo: `${descriptor.clave}:${ejemploId}:<control>` })
  const fuente = porClave(clave)
  if (fuente) return { fuente, id }
  exigir(!p.detallado, `«detallado» amplía solo fichas de contratos: quítalo para leer el plan. ${SIN_RED}`)
  return { portal: PORTALES_CON_FICHA.find((x) => x.descriptor.clave === clave)!, id }
}

const OBJETO_EN_LISTADO = 280

const ADVERTENCIA_AMPLIADA =
  'El expediente original de SECOP II (API OCDS y ficha pública) puede estar incompleto o cambiar después de esta lectura.'

const conNit = (nombre: string, nit: string | undefined): string => (nit ? `${nombre} (NIT ${nit})` : nombre)
const marcaFirma = (fecha: string): string => (fecha > fechaBogota() ? `${fecha} (fecha futura publicada por el portal)` : fecha)
const enlaceDe = (f: FuenteContratos, c: Contrato): string => c.enlace ?? `${f.conjunto} (enlace del conjunto: el contrato no trae el suyo)`

const refDe = (f: FuenteContratos, c: Contrato): string => codificarRef(f.descriptor.clave, c.fila ? `${c.id}~${c.fila}` : c.id)

export function elementoDe(f: FuenteContratos, c: Contrato): Elemento {
  const datos = [c.fechaFirma && `Firma: ${marcaFirma(c.fechaFirma)}`, c.valor && `Valor: ${valorLegible(c.valor)}`, c.estado && `Estado publicado: ${c.estado}`].filter(Boolean)
  return {
    titulo: `${conNit(c.entidad, c.nitEntidad)} — contrato ${c.referencia ?? c.id}`,
    lineas: [
      ...(c.contratista ? [`Contratista: ${conNit(c.contratista, c.nitContratista)}`] : []),
      ...(datos.length ? [datos.join(' · ')] : []),
      ...(c.objeto ? [`Objeto: ${recortado(c.objeto, OBJETO_EN_LISTADO)}`] : []),
      `Enlace: ${enlaceDe(f, c)}`,
    ],
    ref: refDe(f, c),
  }
}

const camposBase = (f: FuenteContratos, c: Contrato): Array<readonly [string, string | undefined]> => [
  ['Entidad', conNit(c.entidad, c.nitEntidad)],
  ['Referencia del contrato', c.referencia],
  ['Identificador en SECOP', c.id],
  ['Contratista', c.contratista && conNit(c.contratista, c.nitContratista)],
  ['Objeto', c.objeto],
  ['Tipo de contrato', c.tipo],
  ['Modalidad', c.modalidad],
  ['Fecha de firma', c.fechaFirma && marcaFirma(c.fechaFirma)],
  ['Fecha de inicio', c.fechaInicio],
  ['Fecha de fin', c.fechaFin],
  ['Valor del contrato', c.valor && valorLegible(c.valor)],
  ['Estado publicado', c.estado],
  ['Ubicación', c.ubicacion],
  ['Proceso de compra', c.proceso],
  ['Última actualización en SECOP', c.actualizado],
  ['Enlace oficial', enlaceDe(f, c)],
  ['ref', refDe(f, c)],
]

// La primera página comparte espacio con la ficha; las siguientes traen solo documentos y empiezan por el primero.
const DOCUMENTOS_EN_FICHA = 20
const DOCUMENTOS_POR_PAGINA = 70

function documentosDe({ documentos: d }: Expediente, pagina: number): ReadonlyArray<readonly [string, string]> {
  if (!('lista' in d)) return []
  const total = d.lista.length
  if (!total) return [['Documentos', 'La ficha original no lista documentos descargables.']]
  const [desde, cuantos] = pagina === 1 ? [0, DOCUMENTOS_EN_FICHA] : [(pagina - 2) * DOCUMENTOS_POR_PAGINA, DOCUMENTOS_POR_PAGINA]
  const tramo = d.lista.slice(desde, desde + cuantos)
  const quedan = desde + tramo.length < total
  const sigue = quedan ? `; ${pagina === 1 ? 'la lista completa' : 'los siguientes'}, con esta ref, detallado=true y pagina=${pagina + 1}` : ''
  if (!tramo.length) return [['Documentos', `La página ${pagina} está más allá del final: hay ${total} documentos.`]]
  return [
    ['Descarga de un documento', `${d.plantilla} (pon su id en lugar de <id>)`],
    [`Documentos ${desde + 1} a ${desde + tramo.length} de ${total}${sigue}`, `\n${tramo.map((x) => `${x.id} ${x.nombre}`).join('\n')}`],
  ]
}

/** Una página de los documentos de un expediente, sin repetir la ficha. */
const paginaDeDocumentos = (f: FuenteContratos, c: Contrato, e: Expediente, pagina: number): Ficha => ({
  fuente: f.descriptor,
  titulo: `Contrato ${c.referencia ?? c.id} — ${c.entidad}`,
  campos: [...documentosDe(e, pagina), ['Enlace oficial', enlaceDe(f, c)], ['ref', refDe(f, c)]],
  pie: [
    ...('lista' in e.documentos && e.documentos.aviso ? [`Aviso de la capa ampliada: ${e.documentos.aviso}`] : []),
    'noLeidos' in e.documentos ? e.documentos.noLeidos : ADVERTENCIA_AMPLIADA,
  ],
})

function camposDelExpediente(e: Expediente, c: Contrato): Array<readonly [string, string | undefined]> {
  const otro = (url: string | undefined): string | undefined => (url === c.enlace ? undefined : url)
  return [
    ...e.campos,
    ...documentosDe(e, 1),
    ['Ficha original del contrato', otro(e.fichaOriginal)],
    ['Expediente SECOP II', otro(e.oportunidad)],
    ['Identificador OCDS', e.ocid],
  ]
}

type Ampliado = { readonly expediente?: Expediente; readonly relacionados?: Relacionados }

/** La ficha de un contrato; ampliada, también lo que publican su expediente y los conjuntos que lo nombran. */
export function fichaDe(f: FuenteContratos, c: Contrato, { expediente: e, relacionados: r }: Ampliado = {}): Ficha {
  const base = camposBase(f, c)
  return {
    fuente: f.descriptor,
    titulo: `Contrato ${c.referencia ?? c.id} — ${c.entidad}`,
    campos: [['Aviso', c.aviso] as const, ...base, ['Otros contratos del mismo proceso', c.otros] as const, ...(e ? camposDelExpediente(e, c) : []), ...(r?.campos ?? [])].filter((x): x is readonly [string, string] => x[1] !== undefined),
    pie: [
      ...lineaDeAusentes(base),
      f.advertencia,
      ...(e?.sinRelease ? [`Aviso de la capa ampliada: ${e.sinRelease}`] : []),
      ...(e && 'lista' in e.documentos && e.documentos.aviso ? [`Aviso de la capa ampliada: ${e.documentos.aviso}`] : []),
      ...(e && 'noLeidos' in e.documentos ? [`Aviso de la capa ampliada: ${e.documentos.noLeidos}`] : []),
      ...(r?.avisos.map((a) => `Aviso de la capa ampliada: ${a}`) ?? []),
      ...(e ? [ADVERTENCIA_AMPLIADA] : []),
    ],
  }
}

function identidad(campo: string, f: FiltroIdentidad | undefined): string | undefined {
  if (!f) return undefined
  if (f.clase === 'nombre') return `${campo} por nombre que contiene «${f.nombre}»`
  const [base, escrito] = [baseDeNit(f.nit), dvEscrito(f.nit)]
  const calculado = digitoDeVerificacion(base)
  const notas = [
    f.sinCerosDe && avisoNitSinCeros(f.sinCerosDe, f.nit),
    escrito !== undefined && escrito !== calculado && `el dígito de verificación ${escrito} no corresponde al calculado, ${calculado}; se buscó por la base ${base}`,
  ].filter(Boolean)
  const nota = notas.length ? ` (${notas.join('; ')})` : ''
  return `${campo} por NIT ${f.nit}${nota}`
}

/** Los filtros aplicados en palabras; `deQue` dice a qué fecha se refiere `desde`. */
export const filtrosDe = (f: FiltroContratos, deQue = 'firmados desde'): string =>
  [
    f.palabras && `palabras «${f.palabras}»`,
    identidad('entidad', f.entidad),
    identidad('contratista', f.contratista),
    f.desde && `${deQue} ${f.desde}`,
    f.hasta && `hasta ${f.hasta}`,
    f.valorMin !== undefined && `valor desde ${valorLegible(String(f.valorMin))}`,
    f.valorMax !== undefined && `valor hasta ${valorLegible(String(f.valorMax))}`,
    ...(['modalidad', 'tipo', 'estado', 'departamento'] as const).map((k) => f[k] && `${k} «${f[k]}»`),
    `limite ${f.limite}`,
  ]
    .filter(Boolean)
    .join('; ')

type Texto = { readonly desde: string; readonly sobreVacio: string; readonly advertencia: string }

const TEXTOS: Readonly<Record<string, Texto>> = {
  multas: {
    desde: 'publicadas desde',
    sobreVacio: 'Un vacío no prueba que el contratista no tenga sanciones: solo están las que las entidades registraron en SECOP I.',
    advertencia: 'Multas y sanciones que las entidades registraron en SECOP I, en datos.gov.co: no es un certificado de antecedentes ni prueba que la sanción siga vigente, esté en firme o no se haya revocado; verifica el acto en el enlace.',
  },
  proponentes: {
    desde: 'procesos publicados desde',
    sobreVacio: 'Un vacío no prueba que no haya habido proponentes: cada plataforma publica solo los suyos.',
    advertencia: 'Proponentes tal como los publica SECOP en datos.gov.co: presentar una propuesta no implica adjudicación ni contrato; verifica en el enlace.',
  },
  paa: {
    desde: 'planes de años desde',
    sobreVacio: 'Un vacío no prueba que la entidad no tenga plan: puede publicarlo en la otra plataforma o con otro nombre.',
    advertencia: 'El plan anual de adquisiciones es una previsión de compras que la entidad puede cambiar: no es un contrato ni obliga a comprar; verifica en el enlace.',
  },
}

type Suelta = { readonly suelta: string; readonly portales: ReadonlyArray<PortalContratacion> }

/** Multas, proponentes o planes: un listado por portal, mezclados por turnos. */
function escribirSuelta({ suelta, portales }: Suelta, filtro: FiltroContratos): Promise<string> {
  const { desde, sobreVacio, advertencia } = TEXTOS[suelta]!
  return buscarEnDominio({ portales, filtro, filtros: filtrosDe(filtro, desde), limite: filtro.limite, pagina: filtro.pagina, sobreVacio, advertencia })
}

/** La ficha de un plan de adquisiciones. */
function escribirFichaSuelta(portal: PortalContratacion, id: string, siFalta: SiFalta): Promise<string> {
  const { sobreVacio, advertencia } = TEXTOS['paa']!
  return leerDeDominio({ portales: [portal], id, extra: undefined, titulo: 'Plan anual de adquisiciones', sobreVacio, advertencia, siFalta })
}

async function consultar(fuente: FuenteContratos, filtro: FiltroContratos): Promise<ResultadoFuente> {
  const { clave, nombre } = fuente.descriptor
  if (!activa(clave)) return { clave, nombre, omitida: avisoApagada(clave, nombre) }
  try {
    const r = await fuente.buscar(filtro)
    const nota = r.repetidos ? `Omití ${r.repetidos} fila(s) repetida(s) por identificador.` : undefined
    return { clave, nombre, elementos: r.contratos.map((c) => elementoDe(fuente, c)), hayMas: r.hayMas, nota }
  } catch (e) {
    return { clave, nombre, fallo: mensajeDe(e) }
  }
}

export async function escribir(p: Parametros, siFalta: SiFalta = 'avisar'): Promise<string> {
  if (p.ref === undefined) {
    const destino = destinoDe(p.fuente)
    const filtro = filtroDe(p, 'suelta' in destino)
    if ('suelta' in destino) return escribirSuelta(destino, filtro)
    const { fuente } = destino
    const { sobreVacio, advertencia } = fuente
    return escribirListadoDeDominio({ filtros: filtrosDe(filtro), fuentes: [await consultar(fuente, filtro)], pagina: filtro.pagina, sobreVacio, advertencia })
  }
  const pedida = fichaPedida(p.ref, p)
  if ('portal' in pedida) return escribirFichaSuelta(pedida.portal, pedida.id, siFalta)
  const { fuente, id } = pedida
  const { clave, nombre } = fuente.descriptor
  if (!activa(clave)) return avisoApagada(clave, nombre)
  const contrato = await fuente.leer(id)
  if (!contrato) {
    throw new Error(`${nombre} respondió sin el contrato ${id}: pudo retirarse o cambiar de identificador después del listado. No prueba que no exista; búscalo de nuevo o revisa ${fuente.conjunto}.`)
  }
  if (p.pagina !== undefined && p.pagina > 1) {
    exigir(fuente.expediente, `«pagina» recorre los documentos del expediente de SECOP II y ${nombre} no los publica por API: están en ${contrato.enlace ?? fuente.conjunto}.`)
    return escribirFichaDeDominio(paginaDeDocumentos(fuente, contrato, await fuente.expediente(contrato), p.pagina))
  }
  const [expediente, relacionados] = p.detallado ? await Promise.all([fuente.expediente?.(contrato), fuente.relacionados(contrato)]) : []
  return escribirFichaDeDominio(fichaDe(fuente, contrato, { expediente, relacionados }))
}
