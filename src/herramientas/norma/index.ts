import { escribirLote, exigirLote } from '../lote.ts'
import { AYUDA_PROYECTOS, escribirProyectos } from './proyectos.ts'
import { VIGENCIA_SIN_SUIN } from './lectura.ts'
import type { Pedido } from './pedido.ts'
import { EJEMPLO_LOTE, type Elemento, type Parametros, pedidoDe, pedidoDeComparacion, schema } from './validacion.ts'
import { codigoPorNombre } from '../../nucleo/norma/codigos.ts'
import { exigir, SIN_RED } from '../../nucleo/parse/errores.ts'
import type { Contenido } from '../../nucleo/respuesta/contenido.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/contenido.ts'
export { TITULO, DESCRIPCION, esquemaPublicado as schema } from './validacion.ts'

export const GUIA = `# Guía de uso de \`norma\`

Lee una norma colombiana o lista normas (Gestor Normativo, SUIN-Juriscol, Senado y normogramas de reguladores). Las sentencias van en \`jurisprudencia\`; el Diario Oficial, en \`buscar_diario_oficial\`.

## Modos (la primera línea de la respuesta dice si es una lectura o una lista)
- **LEE**: \`tipo\`+\`numero\` (y \`anio\`) o \`ref\`, si hay UNA coincidencia. Con varias, las lista con su \`ref\` y no elige.
- **SOLO LISTA**: \`palabras\`, \`tema\`, o \`tipo\` o \`institucion\` sin \`numero\`. \`tema\` es la clasificación oficial del Gestor y no identifica una norma; donde no hay, se busca como palabras y se dice. Con \`institucion="anla"\`, \`tema\` elige las secciones temáticas de Eureka ("licencia ambiental", "cambio climatico", "biodiversidad"…), que agrupan también jurisprudencia y cartillas.
- **El año lo eliges tú**: las fuentes que publican por año (CREG, Superfinanciera, Supertransporte, MinDeporte, conceptos de la Auditoría, Gaceta de la SIC) piden \`anio\`.
- **Códigos por nombre en \`tipo\`**: "código de comercio", "código civil", "estatuto tributario", etc. El Código Civil se lee del Senado artículo por artículo.

Formas de \`ref\`, tal como las da una lista: \`gestor:<id>\`, \`gestor_anexo:<id>:documentos/<archivo>.pdf\`, \`suin:<id>\`, \`creg:docs/<archivo>.htm\`, \`dian:<archivo>.htm\`, \`senado:<archivo>\` (el nombre de la página de la Secretaría del Senado sin \`.html\`, ej. \`senado:ley_1761_2015\`) y \`sectorial:<entidad>:<url>\`.

## Dentro de una norma identificada
- \`articulos\`: artículos enteros y en ese orden (["5", "6"]); un anexo, por su rótulo ("Anexo 1"). Uno que no exista se informa sin tumbar los demás.
- \`paragrafos\` (con \`articulos\`): \`"sin"\` entrega el artículo sin sus parágrafos, \`"solo"\` solo sus parágrafos sin el cuerpo, y \`"2"\` o \`"1, transitorio 2"\` solo esos (\`"transitorio"\` = todos los transitorios). La respuesta dice qué se omitió y qué parágrafos tiene el artículo si pides uno que no existe.
- \`buscar\`: artículos que contienen todas las palabras significativas, comparadas como palabras completas («ser elegido» no casa dentro de «elegidos»); se ignoran las palabras vacías («de», «la», «y»…). Con \`exacto: true\` busca la frase literal, palabras vacías incluidas.
- \`seccion\`: \`"considerandos"\`, \`"historial"\` (reformas anotadas, solo Gestor; \`historial_desde\` = año) o \`"jurisprudencia"\` (providencias que SUIN-Juriscol registra sobre la norma, solo numeración nacional).
- \`desde\` y \`limite_caracteres\` (200-40.000, defecto 8.000): troceo; la respuesta trae escrita la llamada del trozo siguiente. El tope mide solo el texto normativo (no las notas, la cabecera ni los avisos); un artículo que lo supera se entrega entero y la respuesta lo dice. En un PDF escaneado \`desde\` es la PÁGINA y vuelven imágenes para que las lea el modelo, sin OCR.
- \`notas\`: \`"resumen"\` (defecto) agrupa las remisiones \`(Ver …)\` del editor en una línea \`Ver:\` por artículo («Leyes 1436, 1438 y 1474 de 2011; Sentencias C-221/92»); \`"completas"\` las deja literales donde las puso la fuente; \`"ninguna"\` las quita. Las marcas de modificación, derogatoria o adición del texto se conservan siempre. En los normogramas (DIAN, CREG…), salvo con \`"completas"\`, cada nota de vigencia queda sin el título citado de la norma que reforma y la «Legislación Anterior» se cuenta en vez de copiarse. Solo en lecturas: en una lista se rechaza.
- \`cabecera\`: por defecto la lectura empieza por el texto y cierra con una línea de procedencia (enlace oficial y fecha de consulta). Con \`cabecera: true\` añade al inicio la cita oficial, el nivel en la pirámide normativa, la vigencia publicada, las fechas, el medio de publicación y el PDF.

## Proyectos (\`proyectos: true\`)
- Proyectos de ley y de acto legislativo (Cámara y Senado) y de decreto y resolución (SUCOP). NO son normas vigentes y sin \`proyectos\` nunca salen. El estado se traslada como lo publica cada fuente; si las dos cámaras difieren salen ambos.
- **Listar**: \`tipo\` ("ley", "acto legislativo", "decreto", "resolución"; sin él, todos), \`palabras\`, \`numero\` (ley: con \`anio\`; decreto o resolución: el consecutivo PN de SUCOP), \`anio\` (ley: legislatura que empieza ese año; SUCOP: año de cierre de la consulta, sin él solo las consultas abiertas), \`institucion\` ("camara", "senado" o el nombre de una entidad) y \`limite\`.
- **Leer**: \`ref\` (\`proyecto:<fuente>:<id>\`) da la ficha, los documentos numerados y el texto del primero que se puede leer, con \`desde\` y \`limite_caracteres\`; \`ref\` + \`:2\`, \`:3\`… lee otro documento de la lista y \`:memoria\`, la memoria justificativa de un decreto o resolución. Con sufijo o \`desde\` la ficha sale abreviada. Un PDF escaneado vuelve como imágenes, con \`desde\` como página; uno dañado se declara y se da su enlace. En un PDF o una gaceta, \`[Cuadro, columna 2 de 3]\` dice de qué columna del cuadro comparativo es lo que sigue: no atribuyas al texto propuesto lo de otra columna.
- No admite \`comparar\`, \`seccion\`, \`articulos\`, \`buscar\`, \`tema\` ni \`normas\`.

## Varias a la vez
- \`normas\`: hasta 10 elementos, cada uno con su identificación (\`tipo\`+\`numero\`+\`anio\`, \`ref\` o código) y su \`articulos\`, \`buscar\` o \`seccion\`; un elemento que falla sale con su error y los demás se leen. No se combina con parámetros sueltos salvo \`limite\`, \`limite_caracteres\`, \`notas\`, \`cabecera\`, \`exacto\` y \`paragrafos\`, que valen para todos.
- \`comparar: true\` con exactamente dos \`normas\` de UN artículo cada una: diferencia literal por párrafo y palabra (\`[-sale-] {+entra+}\`); no dice cuál prima ni cuál rige.

## Qué devuelve
Texto plano y compacto: párrafos de un salto, sin repetir avisos. La lectura cierra con el enlace oficial y la fecha de consulta; con \`cabecera: true\` añade la cita oficial, el nivel en la pirámide normativa (derivado del tipo) y lo que la ficha no publica. Un «OJO» marca una nota de la fuente que atribuye la reforma a una norma de rango inferior al de la reformada, o una fecha de publicación incoherente: la nota original se conserva. Un artículo con tablas, fórmulas o gráficos que el portal publica como imagen lo avisa y da el PDF. Nunca afirma vigencia: traslada la que publica la fuente y dice cuando no consta. Los normogramas (DIAN, CREG, Supersalud…) traen notas de vigencia, concordancias y doctrina junto a cada artículo; un archivo que el Gestor enlaza como anexo sale como nota con la \`ref\` (\`gestor_anexo:...\`) que lo lee.

## Ejemplos
- \`{tipo:"ley", numero:"909", anio:"2004", articulos:["5","6"]}\`
- \`{tipo:"código de comercio", articulos:["191"]}\`
- \`{tipo:"resolución", numero:"174", anio:"2021", institucion:"creg"}\`
- \`{palabras:"teletrabajo"}\`
- \`{tema:"teletrabajo"}\`
- \`{proyectos:true, tipo:"ley", palabras:"educación"}\`
- \`{proyectos:true, ref:"proyecto:camara:sistema-nacional-del-cuidado"}\`
- \`{ref:"gestor:14861", buscar:"carrera administrativa"}\`
- \`{ref:"gestor:4125", articulos:["40"], notas:"completas", cabecera:true}\`
- \`{ref:"gestor:4125", buscar:"elegir y ser elegido", exacto:true}\`
- \`{tipo:"ley", numero:"100", anio:"1993", articulos:["33"], paragrafos:"2"}\`
- \`{normas:[{tipo:"ley", numero:"909", anio:"2004", articulos:["5","6"]}, {tipo:"código de comercio", articulos:["191"]}]}\`
- \`{comparar:true, normas:[{tipo:"ley", numero:"1581", anio:"2012", articulos:["1"]}, {tipo:"ley", numero:"1266", anio:"2008", articulos:["1"]}]}\`
`

const MODO = { lectura: 'Lectura de una norma.', lista: 'Lista de normas.', comparacion: 'Comparación de dos artículos.' } as const
const VALEN_PARA_TODAS: ReadonlySet<string> = new Set(['limite', 'limite_caracteres', 'notas', 'cabecera', 'exacto', 'paragrafos', 'comparar', 'proyectos'])
const ADMITIDOS_CON_PROYECTOS: ReadonlySet<string> = new Set(['proyectos', 'tipo', 'numero', 'anio', 'palabras', 'institucion', 'ref', 'limite', 'desde', 'limite_caracteres'])

async function escribirUna(p: Pedido): Promise<Contenido> {
  const r: Contenido & { readonly esLista?: true } = await p.escribir()
  const clase = r.esLista ? 'lista' : p.clase
  return { texto: clase === 'lectura' && !p.cabecera ? r.texto : `${MODO[clase]}\n${r.texto}`, imagenes: r.imagenes }
}

function etiquetaDe(e: Elemento): string {
  const [tipo, numero, anio, institucion, ref] = [e.tipo, e.numero, e.anio, e.institucion, e.ref].map((v) => v?.trim() || undefined)
  const arts = e.articulos ?? []
  const articulos = arts.length > 1 ? `, arts. ${arts.slice(0, -1).join(', ')} y ${arts.at(-1)}` : arts.length ? `, art. ${arts[0]}` : ''
  const quien = tipo ? tipo.charAt(0).toUpperCase() + tipo.slice(1) : 'Norma'
  const de = institucion ? ` (${institucion})` : ''
  const nombre = (): string => {
    if (ref) return `ref "${ref}"`
    const codigo = tipo && codigoPorNombre(tipo, anio)
    if (codigo) return codigo.nombre
    if (numero) return `${quien} ${numero}${anio ? ` de ${anio}` : ''}${de}`
    if (tipo) return anio ? `${quien} de ${anio}` : `${quien}${de}`
    return institucion ? `Normas de ${institucion}` : 'norma sin identificar'
  }
  return `${nombre()}${articulos}`
}

/** La línea de «SUIN no disponible» se dice una vez por respuesta, no una por norma del lote. */
function unaVez(texto: string, linea: string): string {
  let vista = false
  return texto.split('\n').filter((l) => l !== linea || (!vista && (vista = true))).join('\n')
}

/** Los proyectos van aparte: ni cascada ni lote, y su primera línea ya dice que no son normas. */
async function conProyectos(p: Parametros): Promise<Contenido> {
  const sobran = Object.entries(p).flatMap(([k, v]) => (v === undefined || v === false || ADMITIDOS_CON_PROYECTOS.has(k) ? [] : [k]))
  exigir(!sobran.length, `Con proyectos:true no aplica «${sobran.join('», «')}». ${AYUDA_PROYECTOS} ${SIN_RED}`)
  const { normas: _, ...resto } = p
  return escribirProyectos(schema.parse(resto))
}

export async function escribir(p: Parametros): Promise<Contenido> {
  if (p.proyectos) return conProyectos(p)
  const { normas, ...resto } = p
  const lote = normas && {
    que: 'normas' as const,
    elementos: normas,
    sobran: Object.entries(resto).flatMap(([k, v]) => (v === undefined || VALEN_PARA_TODAS.has(k) ? [] : [k])),
    ejemplo: EJEMPLO_LOTE,
  }
  if (lote) exigirLote(lote)
  const r = schema.parse(resto)
  if (r.comparar) return escribirUna(pedidoDeComparacion(normas ?? [], r))
  if (!lote) return escribirUna(pedidoDe(r))
  const { limite, limite_caracteres, notas, cabecera, exacto, paragrafos } = resto
  const c = await escribirLote<Elemento>({ ...lote, etiquetaDe, escribir: async (e) => escribirUna(pedidoDe(schema.parse({ ...e, limite, limite_caracteres, notas, cabecera, exacto, paragrafos }))) })
  return { ...c, texto: unaVez(c.texto, VIGENCIA_SIN_SUIN) }
}
