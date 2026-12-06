import { registrar } from './adaptador.ts'
import mintrabajo from './propios/mintrabajo.ts'
import minenergia from './propios/minenergia.ts'
import mintransporte from './propios/mintransporte.ts'
import minciencias from './propios/minciencias.ts'
import mincit from './propios/mincit.ts'
import { ansv } from './propios/ansv.ts'
import superfinanciera from './propios/superfinanciera.ts'
import { ica, minagricultura } from './tabla/agro.ts'
import { parques } from './tabla/ambiente.ts'
import { sic, supersociedades } from './tabla/comercio.ts'
import { anm } from './tabla/mineria.ts'
import { cancilleria, invima, mineducacion, mintic, supersalud } from './tabla/normogramas.ts'
import { ant } from './tabla/tierras.ts'
import { supertransporte } from './tabla/transporte.ts'
import { unidadvictimas } from './tabla/victimas.ts'

registrar(
  // Primario: agropecuario y extractivo
  minagricultura,
  minenergia,
  ica,
  anm,
  ant,
  // Secundario y terciario: industria, comercio, consumo y servicios
  mincit,
  supersociedades,
  sic,
  invima,
  superfinanciera,
  supersalud,
  // Transversales: trabajo, educación, transporte, víctimas y ambiente
  mintrabajo,
  mineducacion,
  mintic,
  cancilleria,
  minciencias,
  ansv,
  supertransporte,
  mintransporte,
  unidadvictimas,
  parques,
)
