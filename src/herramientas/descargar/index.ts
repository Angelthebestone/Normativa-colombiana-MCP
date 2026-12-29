import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import { type Guardado, guardar, prepararCarpeta } from '../../nucleo/descarga/fichero.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { estricto, textoOpcional } from '../../nucleo/parse/normalizar.ts'
import { mensajeDe } from '../../nucleo/registro.ts'
import { MAXIMO_POR_LOTE } from '../lote.ts'
import type { Documento, Pedido } from './documento.ts'
import { obtener } from './dominios.ts'

// Escribe en disco pero nunca borra ni pisa: repetir la llamada deja los mismos ficheros.
export const ANOTACIONES: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true }

export const TITULO = 'Descargar documentos a una carpeta'

export const DESCRIPCION =
  'Guarda en disco hasta 10 documentos de las demás herramientas: el original si la fuente lo publica y, si no, su texto en .md. De un proyecto guarda uno, quizá no el radicado. Cada uno: la ref de un listado o, si es norma, tipo, numero y anio. Devuelve ruta, bytes, formato y origen, nunca el texto. No sobrescribe. Más en guia://descargar.'

const numeroOAnio = z.coerce.string().optional()

export const schema = estricto({
  documentos: z
    .array(estricto({ ref: textoOpcional('La ref de un listado o lectura'), tipo: textoOpcional('Sin ref: "ley", "decreto", "diario oficial"…'), numero: numeroOAnio, anio: numeroOAnio, institucion: textoOpcional('Regulador, como en norma') }))
    .min(1)
    .max(MAXIMO_POR_LOTE)
    .describe(`De 1 a ${MAXIMO_POR_LOTE}; cada uno con ref, o tipo, numero y anio`),
  carpeta: textoOpcional('Ruta absoluta; sin ella, Descargas/normativa-colombia'),
})

export type Parametros = z.infer<typeof schema>

export const GUIA = `# Guía de uso de \`descargar\`

Guarda documentos en una carpeta del equipo donde corre el servidor. La respuesta da la ruta, los bytes, el formato y la URL de origen de cada uno, nunca su texto: para leerlo usa \`norma\` o \`jurisprudencia\`.

## Parámetros
- \`documentos\`: de 1 a 10. Se guarda un fichero por documento; el que falla dice por qué y los demás se guardan, en el orden pedido.
- \`carpeta\`: ruta absoluta (se crea si falta). Sin ella, \`Descargas/normativa-colombia\` del usuario o la de \`CARPETA_DESCARGAS\`.

## Cómo pedir cada documento
| Qué | Forma |
| --- | --- |
| Norma | la \`ref\` de \`norma\` (\`gestor:\`, \`gestor_anexo:\`, \`suin:\`, \`creg:\`, \`dian:\`, \`senado:\`, \`sectorial:\`) o \`{tipo, numero, anio, institucion}\` |
| Proyecto | la \`ref\` que da \`norma\` con \`proyectos:true\` (\`proyecto:sucop:37292\`; \`:memoria\` para la memoria y \`:2\`, \`:3\`… para otro documento de su lista). Sin sufijo se guarda el primero que se puede leer |
| Código por nombre | \`{tipo:"código de comercio"}\` |
| Corte Constitucional | \`constitucional:C-337/11\`, \`constitucional:<ruta o URL de la lista>\` |
| Corte Suprema | \`suprema:<sala>:<ruta de la lista>\` |
| Consejo de Estado | \`consejo_estado:<id de la lista>\` o \`consejo_estado:<radicado>\` si tiene una sola providencia |
| SIC | \`sic:<id>\`, la ref de la lista |
| JEP | \`jep:<ruta de la lista>\` |
| Laudos CCB, Supersociedades | \`ccb:<id>\`, \`supersociedades:<id>\` |
| Contratación, empresa, persona, datos, comercio exterior | la \`ref\` del listado (\`empresa\` con \`dian_comercio\` añade \`anio\`) |
| Diario Oficial | \`{tipo:"diario oficial", numero:"53160"}\` |

Multas y proponentes no dan \`ref\`: su listado ya es todo lo que publican.

## Qué se guarda
- **El original** (PDF, Word, Excel o ZIP) cuando la fuente publica un fichero: Gestor, reguladores con PDF, Consejo de Estado, Gaceta del Congreso y Diario Oficial.
- **El texto completo en .md**, con título, enlace y fecha de consulta, en lo demás. En una norma, la cabecera trae la vigencia que publica la fuente. Un código del Senado se baja parte por parte: el Código Civil son 84 páginas y tarda más de un minuto.
- **La ficha** que escribe su herramienta, en contratación, empresa, persona, datos (10 filas en un dataset) y comercio exterior (la consulta entera si cabe en 5 páginas; si no, la primera y cómo pedir el resto), con sus mismas omisiones y advertencias.

## Datos personales
La SIC, la JEP, la Supersociedades, los laudos de la CCB, los actos de la SIC y los avisos de la ANM se leen con las cédulas ocultas: se guarda ese texto censurado, no el original.

## Repetir
Un fichero nunca se sobrescribe. Si ya hay uno igual se reutiliza y se dice; si el contenido difiere, el nuevo lleva \`_1\`, \`_2\`…

## Ejemplos
- \`{documentos:[{tipo:"ley", numero:"909", anio:"2004"}]}\`
- \`{documentos:[{ref:"constitucional:C-337/11"}, {ref:"gestor:14861"}], carpeta:"/home/ana/caso"}\`
`

type Obtenido = { readonly documento: Documento } | { readonly fallo: string }

async function pedir(p: Pedido): Promise<Obtenido> {
  try {
    const identificado = p.numero !== undefined || p.tipo !== undefined
    exigir(p.ref === undefined ? identificado : p.tipo === undefined && p.numero === undefined && p.institucion === undefined, 'Cada documento va con «ref», o con «tipo», «numero» y «anio»: no con las dos cosas ni con ninguna.')
    return { documento: await obtener(p) }
  } catch (e) {
    return { fallo: e instanceof z.ZodError ? e.issues.map((x) => x.message).join(' ') : mensajeDe(e) }
  }
}

const etiquetaDe = (p: Pedido): string => p.ref?.trim() || [p.tipo, p.numero, p.anio && `de ${p.anio}`, p.institucion && `(${p.institucion})`].filter(Boolean).join(' ') || 'sin identificar'

const FORMATO: Readonly<Record<string, string>> = { md: 'Markdown', pdf: 'PDF', docx: 'Word', doc: 'Word', xlsx: 'Excel', xls: 'Excel', zip: 'ZIP' }

function lineas(d: Documento, g: Guardado): string {
  return [
    `${g.yaEstaba ? 'Ya estaba (mismo contenido)' : 'Guardado'}: ${g.ruta}`,
    `${g.bytes} bytes · ${FORMATO[d.extension] ?? d.extension} ${d.clase === 'original' ? '(fichero original)' : '(texto)'}`,
    `Origen: ${d.origen}`,
    ...(d.aviso ? [d.aviso] : []),
  ].join('\n')
}

type Escrito = { readonly texto: string; readonly estado: 'nuevo' | 'ya' | 'error' }

function escribirUno(carpeta: string, r: Obtenido): Escrito {
  if ('fallo' in r) return { texto: `Error: ${r.fallo}`, estado: 'error' }
  try {
    const g = guardar(carpeta, r.documento)
    return { texto: lineas(r.documento, g), estado: g.yaEstaba ? 'ya' : 'nuevo' }
  } catch (e) {
    return { texto: `Error: no se pudo guardar en "${carpeta}": ${mensajeDe(e)}`, estado: 'error' }
  }
}

/** Trae los documentos a la vez y los guarda en el orden pedido, así los sufijos no dependen de qué portal responde antes. */
export async function escribir(p: Parametros): Promise<string> {
  const carpeta = prepararCarpeta(p.carpeta)
  const obtenidos = await Promise.all(p.documentos.map(pedir))
  const escritos = obtenidos.map((r) => escribirUno(carpeta, r))
  const cuantos = (estado: Escrito['estado']): number => escritos.filter((e) => e.estado === estado).length
  return [
    `Carpeta: ${carpeta}`,
    ...escritos.map((e, i) => `${i + 1}. ${etiquetaDe(p.documentos[i]!)}\n${e.texto}`),
    `${cuantos('nuevo')} guardado(s), ${cuantos('ya')} que ya estaba(n), ${cuantos('error')} con error.`,
  ].join('\n\n')
}
