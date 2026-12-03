/**
 * Alta de los reguladores sectoriales, en el orden en que los ve quien consulta:
 * primario, secundario y terciario, y al final los transversales.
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
