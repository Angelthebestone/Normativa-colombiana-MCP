/**
 * Alta de los reguladores sectoriales.
 *
 * El orden es el que ve quien consulta: primero el sector primario, luego el
 * secundario y el terciario, y al final los transversales. Añadir un regulador
 * de los que comparten motor es añadir su fila a la tabla de su sector; los
 * cuatro portales cuyo listado no es una lista (Mintrabajo, Supertransporte,
 * Superfinanciera y Mintransporte) traen su propio fichero.
 *
 * `registrar()` valida antes de dar de alta: un adaptador sin tipos de documento,
 * sin prueba mínima o sin advertencia no entra. Lo que no se puede añadir en
 * silencio es una fuente sin `advertencia`: es lo que impide que un vacío se lea
 * como «esa norma no existe».
 */
import { registrar } from '../sectorial.ts'
import mintrabajo from './mintrabajo.ts'
import mintransporte from './mintransporte.ts'
import superfinanciera from './superfinanciera.ts'
import { ica, minagricultura } from './tabla/agro.ts'
import { parques } from './tabla/ambiente.ts'
import { sic, supersociedades } from './tabla/comercio.ts'
import { anm } from './tabla/mineria.ts'
import { invima, mineducacion, supersalud } from './tabla/normogramas.ts'
import { ant } from './tabla/tierras.ts'
import { supertransporte } from './tabla/transporte.ts'
import { unidadvictimas } from './tabla/victimas.ts'

registrar(
  // Primario: agropecuario y extractivo
  minagricultura,
  ica,
  anm,
  ant,
  // Secundario y terciario: industria, comercio, consumo y servicios
  supersociedades,
  sic,
  invima,
  superfinanciera,
  supersalud,
  // Transversales: trabajo, educación, transporte, víctimas y ambiente
  mintrabajo,
  mineducacion,
  supertransporte,
  mintransporte,
  unidadvictimas,
  parques,
)
