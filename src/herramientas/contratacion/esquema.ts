import { z } from 'zod'

import { estricto, textoNoVacio } from '../../nucleo/parse/normalizar.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'

export const TITULO = 'Buscar contratos estatales publicados'

export const DESCRIPCION =
  'Busca contratos estatales publicados en SECOP II. Por defecto, búsqueda y ficha leen datos.gov.co (jbjy-vk9h): ' +
  'la búsqueda exige palabras, entidad o contratista (al menos uno; nombre o NIT), desde/hasta (AAAA-MM-DD), limite (1-10) y pagina; cada resultado trae ref, y la ficha base usa solo ref. ' +
  'detallado:true (solo ficha con ref) amplía con el expediente original de SECOP II: planeación, proceso, adjudicación, ejecución, pagos y documentos con descarga directa. ' +
  'Con enlace y fecha oficiales; no certifica ni prueba vigencia, ejecución o estado procesal. Más en guia://contratacion.'

export const LIMITE_POR_DEFECTO = 5
export const LIMITE_MAXIMO = 10
// Socrata pagina con $offset: 1.000 páginas de 10 son 10.000 contratos, más de lo que una consulta acotada pide.
export const PAGINA_MAXIMA = 1_000

// Los rangos se comprueban en `pedido.ts` para que el error explique el rango y cómo seguir, no solo «≤ 10».
export const schema = estricto({
  palabras: textoNoVacio('palabras').optional().describe('Texto libre en los campos del contrato (objeto, entidad, contratista…)'),
  entidad: textoNoVacio('entidad').optional().describe('Entidad contratante por nombre o NIT ("890.201.222-0")'),
  contratista: textoNoVacio('contratista').optional().describe('Contratista por nombre o NIT'),
  desde: z.string().optional().describe('Fecha de firma inicial, AAAA-MM-DD'),
  hasta: z.string().optional().describe('Fecha de firma final, AAAA-MM-DD'),
  limite: z.coerce.number().int().optional().describe(`Contratos por página (1-${LIMITE_MAXIMO}, defecto ${LIMITE_POR_DEFECTO}). Solo búsqueda`),
  pagina: z.coerce.number().int().optional().describe('Página de resultados (1 o más, defecto 1). Solo búsqueda'),
  ref: textoNoVacio('ref').optional().describe('ref de un resultado: lee su ficha. No se combina con filtros'),
  detallado: z
    .boolean()
    .optional()
    .describe(
      'Solo ficha: true amplía con el expediente original de SECOP II (planeación, adjudicación, ejecución, pagos y documentos).',
    ),
})

export type Parametros = z.infer<typeof schema>
