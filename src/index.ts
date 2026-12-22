import './arranque.ts'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import type { CallToolResult, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import type { z } from 'zod'
import { catalogoDeFuentes, FUENTES_APAGADAS, herramientaActiva, HERRAMIENTAS_ACTIVAS, OMISIONES } from './catalogo.ts'
import * as buscarDiarioOficial from './herramientas/buscar_diario_oficial/index.ts'
import * as contratacion from './herramientas/contratacion/index.ts'
import * as jurisprudencia from './herramientas/jurisprudencia/index.ts'
import * as norma from './herramientas/norma/index.ts'
import { avisosDeControles } from './nucleo/dominios/controles.ts'
import { fechaBogota } from './nucleo/fecha.ts'
import { redResumen, VERSION } from './nucleo/http/index.ts'
import { registrar } from './nucleo/registro.ts'
import { DESCARGO } from './nucleo/respuesta/alcance.ts'
import { soloTexto, type Contenido } from './nucleo/respuesta/contenido.ts'
import { buscarVersionNueva, tomarAvisoVersion } from './servidor/aviso_version.ts'
import { instrucciones } from './servidor/instrucciones.ts'
import { registrarPrompts } from './servidor/prompts.ts'

// Abrir la conexión con npm retrasaba 90 ms la respuesta al primer mensaje del cliente (medido el 2026-12-21).
const ESPERA_VERSION_MS = 1000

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

/** Ejecuta una herramienta y anota en stderr cuánto tardó y qué red gastó. */
async function anotando(herramienta: string, ejecutar: () => Promise<string | Contenido>): Promise<CallToolResult> {
  const inicio = performance.now()
  let error: string | undefined
  try {
    return resultadoDe(await ejecutar())
  } catch (e) {
    error = String(e)
    throw e
  } finally {
    registrar({ ts: new Date().toISOString(), herramienta, ms: Math.round(performance.now() - inicio), ok: error === undefined, ...redResumen(), error })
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

function registrarRecurso(nombre: string, uri: string, titulo: string, descripcion: string, texto: () => string): void {
  const mimeType = 'text/markdown'
  server.registerResource(nombre, uri, { title: titulo, description: descripcion, mimeType }, ({ href }) => ({ contents: [{ uri: href, mimeType, text: texto() }] }))
}

function registrarHerramienta<S extends z.ZodTypeAny>(nombre: string, m: Herramienta<S>, sobreLaGuia: string): void {
  if (!herramientaActiva(nombre)) return
  const { TITULO: title, DESCRIPCION: description, ANOTACIONES: annotations, schema } = m
  server.registerTool<z.ZodTypeAny, z.ZodTypeAny>(nombre, { title, description, annotations, inputSchema: schema }, (p: z.infer<S>) => anotando(nombre, () => m.escribir(p)))
  registrarRecurso(`guia-${nombre.replaceAll('_', '-')}`, `guia://${nombre}`, `Guía de uso de ${nombre}`, sobreLaGuia, () => m.GUIA)
}

registrarHerramienta('norma', norma, 'Modos, códigos, secciones, lote, comparación y ejemplos de norma.')
registrarHerramienta('jurisprudencia', jurisprudencia, 'Cortes, identificaciones, secciones, citada_por, filtros y ejemplos.')
registrarHerramienta('buscar_diario_oficial', buscarDiarioOficial, 'Filtros, volumen y alcance de la consulta del Diario Oficial.')
registrarHerramienta('contratacion', contratacion, 'Modos, filtros, NIT, paginación, ejemplos y límites de SECOP II.')
registrarRecurso('catalogo-fuentes', 'catalogo://fuentes', 'Catálogo de fuentes oficiales', 'Fuentes por dominio con acceso, cobertura, limitaciones y capacidades.', catalogoDeFuentes)
// Los cinco prompts piden leer o buscar con norma.
if (herramientaActiva('norma')) registrarPrompts(server)

await server.connect(new StdioServerTransport())
setTimeout(buscarVersionNueva, ESPERA_VERSION_MS).unref()
