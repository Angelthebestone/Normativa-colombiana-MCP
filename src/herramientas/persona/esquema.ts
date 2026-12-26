import { z } from 'zod'
import { estricto, textoNoVacio } from '../../nucleo/parse/normalizar.ts'

export const TITULO = 'Consultar registros públicos de personas'

export const DESCRIPCION =
  'Busca a una persona en registros públicos profesionales, sanciones públicas, cargos públicos y hojas de vida académicas de Colombia. Exige nombre o registro (número de tarjeta o matrícula); profesion y fuente acotan. Cada resultado trae ref, que lee su ficha. Advierte de homónimos y no une personas por el nombre. No admite cédula ni consulta antecedentes, solvencia o idoneidad, y un vacío no prueba que no haya sanciones. Más en guia://persona.'

export const schema = estricto({
  nombre: textoNoVacio('nombre').optional().describe('Nombre o apellidos; deben aparecer todas las palabras'),
  registro: textoNoVacio('registro').optional().describe('Número de tarjeta o matrícula profesional, o código RH de CvLAC; nunca la cédula'),
  profesion: textoNoVacio('profesion').optional().describe('Profesión: "abogado", "ingeniero", "arquitecto"…'),
  fuente: textoNoVacio('fuente').optional().describe('Clave de una sola fuente; sin ella, todas'),
  limite: z.coerce.number().int().optional().describe('Registros por página (1-10, defecto 10). Solo búsqueda'),
  pagina: z.coerce.number().int().optional().describe('Página (1 o más, defecto 1). Solo búsqueda'),
  ref: textoNoVacio('ref').optional().describe('ref de un resultado: lee su ficha. No se combina con filtros'),
}, ' Este dominio no consulta identidad (documento, cédula), antecedentes ni solvencia: los selectores son nombre o registro (número de tarjeta o matrícula profesional).')

export type Parametros = z.infer<typeof schema>
