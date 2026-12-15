import { registrar } from './adaptador.ts'
import mintrabajo from './propios/mintrabajo.ts'
import minenergia from './propios/minenergia.ts'
import mintransporte from './propios/mintransporte.ts'
import minciencias from './propios/minciencias.ts'
import mincit from './propios/mincit.ts'
import { ansv } from './propios/ansv.ts'
import superfinanciera from './propios/superfinanciera.ts'
import ancp from './propios/ancp.ts'
import aerocivil from './propios/aerocivil.ts'
import auditoria from './propios/auditoria.ts'
import icbf from './propios/icbf.ts'
import minsalud from './propios/minsalud.ts'
import snr from './propios/snr.ts'
import procuraduria from './propios/procuraduria.ts'
import jep from './propios/jep.ts'
import dimar from './propios/dimar.ts'
import sicActos from './propios/sic_actos.ts'
import sicGaceta from './propios/sic_gaceta.ts'
import { ica, minagricultura } from './tabla/agro.ts'
import { parques, minambiente } from './tabla/ambiente.ts'
import { mindeporte } from './tabla/deporte.ts'
import { fogafin, dnp } from './tabla/fiscal.ts'
import { sic, supersociedades } from './tabla/comercio.ts'
import { dnda } from './tabla/derecho_autor.ts'
import { cne } from './tabla/electoral.ts'
import { cndj } from './tabla/disciplinario.ts'
import { inpec } from './tabla/penitenciario.ts'
import { supersolidaria } from './tabla/cooperativo.ts'
import { superservicios } from './tabla/servicios_publicos.ts'
import { minvivienda } from './tabla/vivienda.ts'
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
  // Secundario y terciario: industria, comercio, consumo, salud y servicios
  mincit,
  dnda,
  minsalud,
  supersociedades,
  supersolidaria,
  superservicios,
  snr,
  sic,
  invima,
  superfinanciera,
  supersalud,
  // Transversales: contratación, control fiscal, trabajo, educación, transporte, víctimas y ambiente
  ancp,
  auditoria,
  cne,
  icbf,
  procuraduria,
  cndj,
  inpec,
  mintrabajo,
  mineducacion,
  mintic,
  cancilleria,
  minciencias,
  ansv,
  aerocivil,
  supertransporte,
  mintransporte,
  minvivienda,
  unidadvictimas,
  parques,
  minambiente,
  jep,
  mindeporte,
  dimar,
  fogafin,
  dnp,
  sicActos,
  sicGaceta,
)
