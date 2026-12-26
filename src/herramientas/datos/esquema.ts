import { z } from 'zod'
import { estricto, textoNoVacio } from '../../nucleo/parse/normalizar.ts'

export const TITULO = 'Consultar datos abiertos y estadísticas'

export const DESCRIPCION =
  'Busca datasets públicos de Colombia (estadísticas, territorio, ambiente, energía, economía) y trámites del Estado (SUIT) y lee sus filas. Con palabras, tema o fuente lista datasets con proveedor, cobertura y ref; con ref muestra la ficha del dataset y sus filas, filtradas por desde/hasta (AAAA-MM-DD), territorio o palabras si el dataset los trae. Las cifras salen como las publica el proveedor: no suma, no promedia ni completa valores. Los contratos estatales van en contratacion. Más en guia://datos.'

export const schema = estricto({
  palabras: textoNoVacio('palabras').optional().describe('Texto a buscar en el catálogo o en las filas (con ref)'),
  tema: textoNoVacio('tema').optional().describe('Categoría oficial del catálogo ("Ambiente y Desarrollo Sostenible")'),
  fuente: textoNoVacio('fuente').optional().describe('Clave de una sola fuente; sin ella, todas. Solo búsqueda'),
  ref: textoNoVacio('ref').optional().describe('ref de un dataset: lee su ficha y sus filas'),
  desde: z.string().trim().optional().describe('Fecha inicial de las filas, AAAA-MM-DD. Solo con ref'),
  hasta: z.string().trim().optional().describe('Fecha final de las filas, AAAA-MM-DD. Solo con ref'),
  territorio: textoNoVacio('territorio').optional().describe('Código DANE o nombre oficial de departamento o municipio. Solo con ref'),
  limite: z.coerce.number().int().optional().describe('Datasets o filas por página (1-10, defecto 5)'),
  pagina: z.coerce.number().int().optional().describe('Página (1 o más, defecto 1)'),
})

export type Parametros = z.infer<typeof schema>
