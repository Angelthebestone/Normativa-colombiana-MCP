import './arranque.ts'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'

import { apagadas, DESCARGO, herramientaActiva, NOMBRE_FUENTE } from './nucleo/respuesta/alcance.ts'
import * as buscarDiarioOficial from './herramientas/buscar_diario_oficial/index.ts'
import * as lineaJurisprudencial from './herramientas/linea_jurisprudencial/index.ts'
import * as buscarNormas from './herramientas/buscar_normas/index.ts'
import * as leerNorma from './herramientas/leer_norma/index.ts'
import * as buscarJurisprudencia from './herramientas/buscar_jurisprudencia/index.ts'
import * as buscarJurisprudenciaSuprema from './herramientas/buscar_jurisprudencia_suprema/index.ts'
import * as buscarJurisprudenciaConsejoEstado from './herramientas/buscar_jurisprudencia_consejo_estado/index.ts'
import * as buscarJurisprudenciaSic from './herramientas/buscar_jurisprudencia_sic/index.ts'
import * as leerProvidencia from './herramientas/leer_providencia/index.ts'
import { redResumen, VERSION } from './nucleo/http/index.ts'
import { avisoVersion, iniciarAvisoVersion } from './servidor/aviso_version.ts'
import { fechaBogota } from './nucleo/fecha.ts'
import { INSTRUCCIONES } from './servidor/instrucciones.ts'
import { registrarPrompts } from './servidor/prompts.ts'


const txt = (s: string) => ({
  content: [{ type: 'text' as const, text: `${s}\n\nConsulta del ${fechaBogota()}. ${DESCARGO}${avisoVersion()}` }],
})

// Lo apagado se dice en las instrucciones para que el modelo no busque herramientas omitidas.
const off = apagadas()
const server = new McpServer(
  { name: 'normativa-colombia', version: VERSION },
  {
    instructions: off.length
      ? `${INSTRUCCIONES}\n\nEn esta instalación el operador DESACTIVÓ: ${off.map((k) => NOMBRE_FUENTE[k]).join(', ')}. ` +
        `Sus herramientas no existen aquí y ninguna otra las consulta. Que no aparezcan resultados de ellas no dice ` +
        `nada sobre lo que publican: dilo así si la pregunta las necesita.`
      : INSTRUCCIONES,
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
  escribir: (p: z.infer<S>) => Promise<string>
}

function registrarHerramienta<S extends z.ZodTypeAny>(nombre: string, m: HerramientaV2<S>) {
  return server.registerTool(
    nombre,
    { title: m.TITULO, description: m.DESCRIPCION, annotations: m.ANOTACIONES, inputSchema: m.schema },
    (async (p: z.infer<S>) => txt(await m.escribir(p))) as never,
  )
}

registrarHerramienta('buscar_normas', buscarNormas)
registrarHerramienta('leer_norma', leerNorma)
registrarHerramienta('buscar_jurisprudencia', buscarJurisprudencia)
registrarHerramienta('buscar_jurisprudencia_suprema', buscarJurisprudenciaSuprema)
registrarHerramienta('buscar_jurisprudencia_consejo_estado', buscarJurisprudenciaConsejoEstado)
registrarHerramienta('buscar_jurisprudencia_sic', buscarJurisprudenciaSic)
registrarHerramienta('linea_jurisprudencial', lineaJurisprudencial)
registrarHerramienta('buscar_diario_oficial', buscarDiarioOficial)
registrarHerramienta('leer_providencia', leerProvidencia)

registrarPrompts(server)

await server.connect(new StdioServerTransport())
iniciarAvisoVersion()
