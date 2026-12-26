import { z } from 'zod'
import { estricto, textoNoVacio } from '../../nucleo/parse/normalizar.ts'

export const TITULO = 'Consultar empresas en registros públicos'

export const DESCRIPCION =
  'Busca empresas colombianas por nombre y arma su ficha por NIT con lo que publica cada fuente oficial: identidad, estado, domicilio e información financiera. nombre lista (con limite y pagina) y cada resultado trae ref; nit o ref leen la ficha, con una sección por fuente. Con fuente: marcas y patentes (sipi_*) o comercio exterior (dian_comercio). Si dos fuentes difieren se muestran ambas. No calcula solvencia ni certifica existencia; los contratos estatales van en contratacion. Más en guia://empresa.'

export const schema = estricto({
  nombre: textoNoVacio('nombre').optional().describe('Razón social o parte de ella: lista empresas'),
  nit: textoNoVacio('nit').optional().describe('NIT, con o sin puntos y dígito de verificación ("900.123.456-7"): lee la ficha'),
  ref: textoNoVacio('ref').optional().describe('ref de un resultado: lee su ficha'),
  fuente: textoNoVacio('fuente').optional().describe('Una fuente (guia://empresa); sipi_* y dian_* solo si se piden'),
  anio: z.coerce.number().int().optional().describe('Año, solo dian_comercio'),
  limite: z.coerce.number().int().optional().describe('Empresas por página (1-10, defecto 5). Solo búsqueda'),
  pagina: z.coerce.number().int().optional().describe('Página (1 o más, defecto 1). Solo búsqueda'),
})

export type Parametros = z.infer<typeof schema>
