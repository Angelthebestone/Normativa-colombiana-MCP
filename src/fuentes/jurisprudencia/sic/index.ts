export { enlaceVisor } from './enlace.ts'
export {
  PROCESO_COMPETENCIA_DESLEAL,
  PROCESO_COMPETENCIA_Y_PROPIEDAD,
  PROCESO_CONSUMIDOR,
  PROCESO_PROPIEDAD_INDUSTRIAL,
  type ArchivoSic,
  type ProvidenciaSic,
  type TemaSic,
  type TextoSic,
  type TipoProceso,
  type TipoProvidencia,
} from './providencia.ts'
export {
  ANIO_MAXIMO,
  ANIO_MINIMO,
  construirConsulta,
  LIMITE_POR_DEFECTO,
  TOPE_LIMITE,
  type FiltrosSic,
} from './consulta.ts'
export { buscar } from './busqueda.ts'
export { leerPorId, NoExisteProvidenciaSic } from './texto.ts'
