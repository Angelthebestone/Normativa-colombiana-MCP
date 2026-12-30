import type { Portal } from '../../nucleo/dominios/portal.ts'
import { ARANCEL } from './arancel/index.ts'
import { BANREP } from './banrep/index.ts'
import { BANREP_PUBLICACIONES } from './banrep_publicaciones/index.ts'
import { CKAN_BOGOTA } from './ckan_bogota/index.ts'
import { DANE } from './dane/index.ts'
import { DATOS_GOV } from './datos_gov/index.ts'
import { PORTALES_ARCGIS } from './arcgis/index.ts'
import { SIATA } from './siata/index.ts'
import { SNIES } from './snies/index.ts'
import { SUIT } from './suit/index.ts'
import { TERRIDATA } from './terridata/index.ts'
import { XM } from './xm/index.ts'
import type { ConsultaDatos, FiltroDatos } from './filtros.ts'

export type { ConsultaDatos, FiltroDatos } from './filtros.ts'

export const PORTALES_DATOS: ReadonlyArray<Portal<FiltroDatos, ConsultaDatos>> = [DATOS_GOV, DANE, ...PORTALES_ARCGIS, XM, TERRIDATA, SUIT, CKAN_BOGOTA, SIATA, BANREP, BANREP_PUBLICACIONES, SNIES, ARANCEL]
