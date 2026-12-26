import type { FiltroContratos, PortalContratacion } from '../../fuentes/contratacion/catalogo.ts'
import { buscarEnDominio, leerDeDominio } from '../../nucleo/dominios/consulta.ts'
import { filtrosDe } from './vista.ts'

type Texto = { readonly desde: string; readonly sobreVacio: string; readonly advertencia: string }

const TEXTOS: Readonly<Record<string, Texto>> = {
  multas: {
    desde: 'publicadas desde',
    sobreVacio: 'Un vacío no prueba que el contratista no tenga sanciones: solo están las que las entidades registraron en SECOP I.',
    advertencia: 'Multas y sanciones que las entidades registraron en SECOP I, en datos.gov.co: no es un certificado de antecedentes ni prueba que la sanción siga vigente, esté en firme o no se haya revocado; verifica el acto en el enlace.',
  },
  proponentes: {
    desde: 'procesos publicados desde',
    sobreVacio: 'Un vacío no prueba que no haya habido proponentes: cada plataforma publica solo los suyos.',
    advertencia: 'Proponentes tal como los publica SECOP en datos.gov.co: presentar una propuesta no implica adjudicación ni contrato; verifica en el enlace.',
  },
  paa: {
    desde: 'planes de años desde',
    sobreVacio: 'Un vacío no prueba que la entidad no tenga plan: puede publicarlo en la otra plataforma o con otro nombre.',
    advertencia: 'El plan anual de adquisiciones es una previsión de compras que la entidad puede cambiar: no es un contrato ni obliga a comprar; verifica en el enlace.',
  },
}

type Suelta = { readonly suelta: string; readonly portales: ReadonlyArray<PortalContratacion> }

/** Multas, proponentes o planes: un listado por portal, mezclados por turnos. */
export function escribirSuelta({ suelta, portales }: Suelta, filtro: FiltroContratos): Promise<string> {
  const { desde, sobreVacio, advertencia } = TEXTOS[suelta]!
  return buscarEnDominio({ portales, filtro, filtros: filtrosDe(filtro, desde), limite: filtro.limite, pagina: filtro.pagina, sobreVacio, advertencia })
}

/** La ficha de un plan de adquisiciones. */
export function escribirFichaSuelta(portal: PortalContratacion, id: string): Promise<string> {
  const { sobreVacio, advertencia } = TEXTOS['paa']!
  return leerDeDominio({ portales: [portal], id, extra: undefined, titulo: 'Plan anual de adquisiciones', sobreVacio, advertencia })
}
