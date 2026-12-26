import { z } from 'zod'

import { LIMITE_MAXIMO } from '../../nucleo/dominios/pedido.ts'
import { estricto, textoNoVacio } from '../../nucleo/parse/normalizar.ts'

export const TITULO = 'Buscar contratos estatales publicados'

export const DESCRIPCION = 'Busca contratos estatales publicados en SECOP II o, con fuente:"secop_i", en SECOP I. Lee datos.gov.co y exige al menos un filtro (palabras, entidad o contratista por nombre o NIT, valor, modalidad, tipo, estado o departamento); admite desde/hasta, limite (1-10) y pagina. La ficha usa solo ref; detallado:true añade cambios, proponentes y, en SECOP II, el expediente y sus documentos. No certifica ni prueba vigencia, ejecución o estado procesal. Más en guia://contratacion.'

export const LIMITE_POR_DEFECTO = 5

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
