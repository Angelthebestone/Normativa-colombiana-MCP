import { sinTildes } from '../../nucleo/parse/texto.ts'

export const esActoDePersonal = (texto: string): boolean =>
  /\b(nombramiento|encargo|provisionalidad|periodo de prueba|licencia no remunerada|vacaciones|comisi[óo]n de servicios|insubsistente|renuncia)\b/i.test(
    sinTildes(texto),
  )
