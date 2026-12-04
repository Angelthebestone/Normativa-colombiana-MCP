import { sinTildes } from '../../nucleo/parse/texto.ts'

// Los portales sectoriales mezclan la regulación con la vida interna de la entidad: nombramientos,
// encargos, licencias y renuncias. No son normativa y no deben salir como resultados de una búsqueda.
export const esActoDePersonal = (texto: string): boolean =>
  /\b(nombramiento|encargo|provisionalidad|periodo de prueba|licencia no remunerada|vacaciones|comisi[óo]n de servicios|insubsistente|renuncia)\b/i.test(
    sinTildes(texto),
  )
