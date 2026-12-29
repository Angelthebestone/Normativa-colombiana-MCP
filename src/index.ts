import './arranque.ts'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import type { CallToolResult, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import type { z } from 'zod'
import { catalogoDeFuentes, FUENTES_APAGADAS, herramientaActiva, HERRAMIENTAS_ACTIVAS, OMISIONES } from './catalogo.ts'
import * as buscarDiarioOficial from './herramientas/buscar_diario_oficial/index.ts'
import * as comercioExterior from './herramientas/comercio_exterior/index.ts'
import * as contratacion from './herramientas/contratacion/index.ts'
import * as datos from './herramientas/datos/index.ts'
import * as descargar from './herramientas/descargar/index.ts'
import * as empresa from './herramientas/empresa/index.ts'
import * as jurisprudencia from './herramientas/jurisprudencia/index.ts'
import * as norma from './herramientas/norma/index.ts'
import * as persona from './herramientas/persona/index.ts'
import { avisosDeControles } from './nucleo/dominios/controles.ts'
import { fechaBogota } from './nucleo/fecha.ts'
import { redDesde, redResumen, VERSION } from './nucleo/http/index.ts'
import { registrar } from './nucleo/registro.ts'
import { DESCARGO } from './nucleo/respuesta/alcance.ts'
import { soloTexto, type Contenido } from './nucleo/respuesta/contenido.ts'
import { buscarVersionNueva, tomarAvisoVersion } from './servidor/aviso_version.ts'
import { instrucciones, registrarPrompts } from './servidor/instrucciones.ts'

// Abrir la conexión con npm retrasaba 90 ms la respuesta al primer mensaje del cliente (medido el 2026-12-21).
const ESPERA_VERSION_MS = 1000
// Un error de estas herramientas puede repetir el nombre o el registro que mandó el cliente: en stderr va solo su clase.
const CON_DATOS_PERSONALES: ReadonlySet<string> = new Set(['persona', 'descargar'])

const server = new McpServer(
  { name: 'normativa-colombia', version: VERSION },
  { instructions: instrucciones({ activas: HERRAMIENTAS_ACTIVAS, omitidas: OMISIONES, apagadas: FUENTES_APAGADAS, ignorado: avisosDeControles() }) },
)

function resultadoDe(salida: string | Contenido): CallToolResult {
  const { texto, imagenes } = typeof salida === 'string' ? soloTexto(salida) : salida
  return {
    content: [
      { type: 'text', text: `${texto}\n\nConsulta del ${fechaBogota()}. ${DESCARGO}${tomarAvisoVersion()}` },
      ...imagenes.map(({ datos, mimeType }) => ({ type: 'image' as const, data: Buffer.from(datos).toString('base64'), mimeType })),
    ],
  }
}

/** Ejecuta una herramienta y anota en stderr cuánto tardó y qué red gastó; con llamadas simultáneas, la de todas. */
async function anotando(herramienta: string, ejecutar: () => Promise<string | Contenido>): Promise<CallToolResult> {
  const [inicio, antes] = [performance.now(), redResumen()]
  let error: string | undefined
  try {
    return resultadoDe(await ejecutar())
  } catch (e) {
    error = CON_DATOS_PERSONALES.has(herramienta) && e instanceof Error ? e.name : String(e)
    throw e
  } finally {
    registrar({ ts: new Date().toISOString(), herramienta, ms: Math.round(performance.now() - inicio), ok: error === undefined, ...redDesde(antes), error })
  }
}

type Herramienta<S extends z.ZodTypeAny> = {
  readonly TITULO: string
  readonly DESCRIPCION: string
  readonly ANOTACIONES: ToolAnnotations
  readonly GUIA: string
  readonly schema: S
  escribir(p: z.infer<S>): Promise<string | Contenido>
}

type Recurso = { readonly titulo: string; readonly descripcion: string; readonly texto: () => string }

function registrarRecurso(nombre: string, uri: string, { titulo, descripcion, texto }: Recurso): void {
  const mimeType = 'text/markdown'
  server.registerResource(nombre, uri, { title: titulo, description: descripcion, mimeType }, ({ href }) => ({ contents: [{ uri: href, mimeType, text: texto() }] }))
}

function registrarHerramienta<S extends z.ZodTypeAny>(nombre: string, m: Herramienta<S>, sobreLaGuia: string): void {
  if (!herramientaActiva(nombre)) return
  const { TITULO: title, DESCRIPCION: description, ANOTACIONES: annotations, schema } = m
  server.registerTool<z.ZodTypeAny, z.ZodTypeAny>(nombre, { title, description, annotations, inputSchema: schema }, (p: z.infer<S>) => anotando(nombre, () => m.escribir(p)))
  registrarRecurso(`guia-${nombre.replaceAll('_', '-')}`, `guia://${nombre}`, { titulo: `Guía de uso de ${nombre}`, descripcion: sobreLaGuia, texto: () => m.GUIA })
}

registrarHerramienta('norma', norma, 'Modos, códigos, secciones, lote, comparación y ejemplos de norma.')
registrarHerramienta('jurisprudencia', jurisprudencia, 'Cortes, identificaciones, secciones, citada_por, filtros y ejemplos.')
registrarHerramienta('buscar_diario_oficial', buscarDiarioOficial, 'Filtros, volumen y alcance de la consulta del Diario Oficial.')
registrarHerramienta('contratacion', contratacion, 'Modos, filtros, NIT, paginación, ejemplos y límites de SECOP II.')
registrarHerramienta('empresa', empresa, 'Modos, formato del NIT, secciones por fuente, discrepancias y ejemplos.')
registrarHerramienta('persona', persona, 'Alcance permitido, selectores, homónimos y lo que no se puede afirmar.')
registrarHerramienta('datos', datos, 'Modos, filtros comunes, paginación, advertencias estadísticas y ejemplos.')
registrarHerramienta('comercio_exterior', comercioExterior, 'Mercados, bloques cubiertos, códigos, preferencias y límites de comercio exterior.')
registrarHerramienta('descargar', descargar, 'Formas de ref por fuente, qué se guarda, carpeta y datos censurados.')
registrarRecurso('catalogo-fuentes', 'catalogo://fuentes', {
  titulo: 'Catálogo de fuentes oficiales',
  descripcion: 'Fuentes por dominio con acceso, cobertura, limitaciones y capacidades.',
  texto: catalogoDeFuentes,
})
// Los cinco prompts piden leer o buscar con norma.
if (herramientaActiva('norma')) registrarPrompts(server)

await server.connect(new StdioServerTransport())
setTimeout(buscarVersionNueva, ESPERA_VERSION_MS).unref()
