import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'

/** Las ocho herramientas publicadas solo leen: no tienen efecto sobre nada y miran portales abiertos. */
export const ANOTACIONES: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
}
