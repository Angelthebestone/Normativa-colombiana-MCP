import type { Adaptador } from './adaptador.ts'
import { ant, ica, minagricultura } from './portales/agro.ts'
import { anm, anmAvisos, minambiente, parques } from './portales/ambiente.ts'
import { auditoria, dnda, mincit } from './portales/comercio.ts'
import { ancp, minciencias, sicActos } from './portales/consultas.ts'
import { dnp, fogafin, sic, superfinanciera, supersociedades, supersolidaria } from './portales/economia.ts'
import { anh, anla, minenergia, upme } from './portales/energia.ts'
import { sicGaceta } from './portales/gaceta.ts'
import { gacetaCongreso } from './portales/congreso.ts'
import { cndj, cne, inpec } from './portales/justicia.ts'
import { mintransporte } from './portales/mintransporte.ts'
import { cancilleria, invima, mineducacion, mintic, supersalud, superservicios } from './portales/normogramas.ts'
import { jep, minsalud, procuraduria } from './portales/sharepoint.ts'
import { icbf, mindeporte, mintrabajo, minvivienda, snr, unidadvictimas } from './portales/social.ts'
import { sidn } from './portales/sidn.ts'
import { aerocivil, ansv, dimar, supertransporte } from './portales/transporte.ts'

/** Los reguladores con adaptador, en el orden en que los lista `catalogo://fuentes`. */
export const ADAPTADORES: ReadonlyArray<Adaptador> = [
  upme, anh, anla, minagricultura, minenergia, ica, anm, ant, mincit, dnda, minsalud, supersociedades, supersolidaria, superservicios, snr, sic,
  invima, superfinanciera, supersalud, ancp, auditoria, cne, icbf, procuraduria, cndj, inpec, mintrabajo, mineducacion, mintic, cancilleria,
  minciencias, ansv, aerocivil, supertransporte, mintransporte, minvivienda, unidadvictimas, parques, minambiente, jep, mindeporte, dimar,
  fogafin, dnp, sicActos, sicGaceta, sidn, gacetaCongreso, anmAvisos,
]
