/** Registro de recursos MCP sin depender de herramientas ni fuentes; `src/index.ts` compone los textos. */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'

export type RecursoTexto = {
  readonly nombre: string
  readonly uri: string
  readonly titulo: string
  readonly descripcion: string
  readonly texto: () => string
}

export function registrarRecursos(server: McpServer, recursos: ReadonlyArray<RecursoTexto>): void {
  for (const r of recursos) {
    server.registerResource(
      r.nombre,
      r.uri,
      { title: r.titulo, description: r.descripcion, mimeType: 'text/markdown' },
      (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: r.texto() }] }),
    )
  }
}
