import { sinTildes } from '../../nucleo/parse/texto.ts'

// Los portales sectoriales mezclan nombramientos y encargos con la regulación: no son normativa y no se devuelven.
export const esActoDePersonal = (texto: string): boolean =>
  /\b(nombramiento|encargo|provisionalidad|periodo de prueba|licencia no remunerada|vacaciones|comisi[óo]n de servicios|insubsistente|renuncia)\b/i.test(
    sinTildes(texto),
  )
