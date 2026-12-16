import './arranque.ts'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'

import { apagadas, DESCARGO, NOMBRE_FUENTE } from './nucleo/respuesta/alcance.ts'
import { bloquesMcp, soloTexto, type Contenido } from './nucleo/respuesta/contenido.ts'
import * as buscarDiarioOficial from './herramientas/buscar_diario_oficial/index.ts'
import * as contratacion from './herramientas/contratacion/index.ts'
import * as jurisprudencia from './herramientas/jurisprudencia/index.ts'
import * as norma from './herramientas/norma/index.ts'
import { redResumen, VERSION } from './nucleo/http/index.ts'
import { avisoVersion, iniciarAvisoVersion } from './servidor/aviso_version.ts'
import { fechaBogota } from './nucleo/fecha.ts'
import { instrucciones } from './servidor/instrucciones.ts'
import { registrarPrompts } from './servidor/prompts.ts'
import { registrarRecursos, type RecursoTexto } from './servidor/recursos.ts'
import { catalogoDeFuentes, herramientaActiva, HERRAMIENTAS_ACTIVAS, lineasDeOmision, validarAlArrancar } from './catalogo.ts'

try {
  validarAlArrancar()
} catch (e) {
  process.stderr.write(`normativa-colombia no arranca: ${(e as Error).message}\n`)
  process.exit(1)
}

// El texto cierra con la fecha y el descargo; las imágenes de un escaneo van después, tal cual se leyeron.
const txt = (s: string | Contenido) => {
  const c = typeof s === 'string' ? soloTexto(s) : s
  return {
    content: bloquesMcp({
      texto: `${c.texto}\n\nConsulta del ${fechaBogota()}. ${DESCARGO}${avisoVersion()}`,
      imagenes: c.imagenes,
    }),
  }
}

// Lo apagado se dice en las instrucciones para que el modelo no busque herramientas omitidas.
const server = new McpServer(
  { name: 'normativa-colombia', version: VERSION },
  {
    instructions: instrucciones({
      activas: HERRAMIENTAS_ACTIVAS,
      omitidas: lineasDeOmision(),
      apagadas: apagadas().map((k) => NOMBRE_FUENTE[k] ?? k),
    }),
  },
)

// Registra llamadas a stderr (stdout es JSON-RPC) y omite fuentes apagadas; los `as never` son por inputSchema genérico.
type Registrar = typeof server.registerTool
const registrarOriginal = server.registerTool.bind(server) as Registrar
server.registerTool = ((nombre: string, config: unknown, handler: (...a: unknown[]) => unknown) =>
  !herramientaActiva(nombre) ? undefined : registrarOriginal(
    nombre as never,
    config as never,
    (async (...args: unknown[]) => {
      const t0 = performance.now()
      const anotar = (ok: boolean, error?: string) => {
        const red = redResumen()
        process.stderr.write(
          `${JSON.stringify({ ts: new Date().toISOString(), herramienta: nombre, ms: Math.round(performance.now() - t0), ok, peticiones: red.peticiones, bytes: red.bytes, repetidas: red.repetidas, copias: red.copias, ...(error ? { error } : {}) })}\n`,
        )
      }
      try {
        const r = await handler(...args)
        anotar(true)
        return r
      } catch (e) {
        // Se anota y se relanza: el enrutado de errores del SDK no cambia.
        anotar(false, e instanceof Error ? `${e.name}: ${e.message}` : String(e))
        throw e
      }
    }) as never,
  )) as Registrar

type HerramientaV2<S extends z.ZodTypeAny> = {
  TITULO: string
  DESCRIPCION: string
  ANOTACIONES: ToolAnnotations
  schema: S
  escribir: (p: z.infer<S>) => Promise<string | Contenido>
}

function registrarHerramienta<S extends z.ZodTypeAny>(nombre: string, m: HerramientaV2<S>) {
  return server.registerTool(
    nombre,
    { title: m.TITULO, description: m.DESCRIPCION, annotations: m.ANOTACIONES, inputSchema: m.schema },
    (async (p: z.infer<S>) => txt(await m.escribir(p))) as never,
  )
}

registrarHerramienta('norma', norma)
registrarHerramienta('jurisprudencia', jurisprudencia)
registrarHerramienta('buscar_diario_oficial', buscarDiarioOficial)
registrarHerramienta('contratacion', contratacion)

registrarPrompts(server)
// Una guía por herramienta registrada: la de un dominio apagado no se anuncia.
const GUIAS: ReadonlyArray<RecursoTexto & { readonly herramienta: string }> = [
  {
    herramienta: 'norma',
    nombre: 'guia-norma',
    uri: 'guia://norma',
    titulo: 'Guía de uso de norma',
    descripcion: 'Modos, códigos, secciones, lote, comparación y ejemplos de norma.',
    texto: () => norma.GUIA,
  },
  {
    herramienta: 'jurisprudencia',
    nombre: 'guia-jurisprudencia',
    uri: 'guia://jurisprudencia',
    titulo: 'Guía de uso de jurisprudencia',
    descripcion: 'Cortes, identificaciones, secciones, citada_por, filtros y ejemplos.',
    texto: () => jurisprudencia.GUIA,
  },
  {
    herramienta: 'buscar_diario_oficial',
    nombre: 'guia-buscar-diario-oficial',
    uri: 'guia://buscar_diario_oficial',
    titulo: 'Guía de uso de buscar_diario_oficial',
    descripcion: 'Filtros, volumen y alcance de la consulta del Diario Oficial.',
    texto: () => buscarDiarioOficial.GUIA,
  },
  {
    herramienta: 'contratacion',
    nombre: 'guia-contratacion',
    uri: 'guia://contratacion',
    titulo: 'Guía de uso de contratacion',
    descripcion: 'Modos, filtros, NIT, paginación, ejemplos y límites de SECOP II.',
    texto: () => contratacion.GUIA,
  },
]

registrarRecursos(server, [
  ...GUIAS.filter((g) => herramientaActiva(g.herramienta)),
  {
    nombre: 'catalogo-fuentes',
    uri: 'catalogo://fuentes',
    titulo: 'Catálogo de fuentes oficiales',
    descripcion: 'Fuentes por dominio con acceso, cobertura, limitaciones y capacidades.',
    texto: catalogoDeFuentes,
  },
])

await server.connect(new StdioServerTransport())
iniciarAvisoVersion()
