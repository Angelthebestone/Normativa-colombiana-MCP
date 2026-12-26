import type { Portal } from '../../../nucleo/dominios/portal.ts'
import type { DescriptorFuente } from '../../../nucleo/dominios/tipos.ts'
import { paraComparar } from '../../../nucleo/parse/texto.ts'
import type { ConsultaDatos, FiltroDatos } from '../tipos.ts'
import { buscarArcgis } from './busqueda.ts'
import type { ConfigArcgis } from './rest.ts'
import { leerArcgis } from './ficha.ts'

type Servidor = { readonly soloSiNombra?: RegExp } & Pick<ConfigArcgis, 'carpetas' | 'ejemploId' | 'sinSitemap' | 'propias'> & Pick<DescriptorFuente, 'clave' | 'nombre' | 'portal' | 'cobertura' | 'limitaciones'>

const SERVIDORES: ReadonlyArray<Servidor> = [
  {
    clave: 'ideam',
    nombre: 'IDEAM (ArcGIS REST)',
    portal: 'https://visualizador.ideam.gov.co/gisserver/rest/services',
    cobertura: 'Servicios ArcGIS REST públicos del IDEAM: clima, agua, ecosistemas, suelos, riesgo, SNIF (restauración) e indicadores (medido el 2026-12-25).',
    limitaciones: 'No incluye series crudas de estaciones detrás del bot-check de DHIME; las consultas devuelven atributos tabulares sin geometría y algunas capas antiguas pueden no admitir paginación.',
    carpetas: ['', 'Indicadores', 'SNIF'],
    ejemploId: 'Calidad_Agua/FeatureServer/0',
  },
  {
    clave: 'upra',
    nombre: 'UPRA (ArcGIS REST)',
    portal: 'https://sig.upra.gov.co/server/rest/services',
    cobertura: 'Servicios ArcGIS REST públicos de planificación rural agropecuaria: frontera agrícola, ordenamiento productivo, aptitud del suelo, mercado de tierras, cultivos y restricciones (medido el 2026-12-25).',
    limitaciones: 'Devuelve atributos tabulares sin geometría; la cobertura temporal y municipal depende de cada capa publicada por la UPRA y no se agregan ni suman áreas.',
    carpetas: ['ordenamiento_productivo', 'aptitud_uso_suelo', 'mercado_tierras_rurales', 'monitoreo_cultivos', 'restricciones_condicionantes', 'formalizacion_propiedad'],
    ejemploId: 'ordenamiento_productivo/frontera_agricola/MapServer/0',
  },
  {
    clave: 'igac',
    nombre: 'IGAC (ArcGIS REST)',
    portal: 'https://mapas2.igac.gov.co/server/rest/services',
    cobertura: 'Servicios ArcGIS REST públicos del IGAC: ordenamiento territorial (POT), agrología, límites y ambiente; de catastro solo direcciones territoriales (medido el 2026-12-25).',
    limitaciones: 'Devuelve atributos tabulares sin geometría; varios MapServer antiguos del portal responden «Pagination is not supported» y no admiten lectura paginada por filas.',
    carpetas: ['', 'ordenamiento', 'agrologia', 'catastro', 'limites', 'ambiente'],
    ejemploId: 'TablaCruceSecund/FeatureServer/0',
  },
  {
    clave: 'upme_geo',
    nombre: 'UPME (ArcGIS REST)',
    portal: 'https://geo.upme.gov.co/server/rest/services',
    cobertura: 'Servicios ArcGIS REST públicos de la UPME: cobertura eléctrica por municipio, transmisión, subestaciones, proyectos de generación, consumo sectorial, zonas no interconectadas, gas y recurso solar y eólico (medido el 2026-12-25).',
    limitaciones: 'Devuelve atributos tabulares sin geometría; no incluye las carpetas que piden clave, ni minería, biomasa o recurso hídrico. Las resoluciones de la UPME van en la herramienta norma.',
    carpetas: ['Capas_EnergiaElectrica', 'Capas_Demanda', 'Capas_ZonasNoInterconectadas', 'Capas_Hidrocarburos', 'Capas_FuenteEnergia_Solar', 'Capas_FuenteEnergia_Eolica'],
    ejemploId: 'Capas_EnergiaElectrica/indice_cobertura_energia_electrica_mpio/FeatureServer/0',
  },
  {
    clave: 'transmilenio',
    nombre: 'TransMilenio (ArcGIS REST)',
    portal: 'https://gis.transmilenio.gov.co/arcgis/rest/services',
    cobertura: 'Servicios ArcGIS REST públicos de TransMilenio en Bogotá: estaciones, rutas, trazados, conexiones, patios, paraderos zonales y cable (carpetas Troncal, Zonal y BRT; medido el 2026-12-25).',
    limitaciones: 'Devuelve atributos tabulares sin geometría; excluye carpetas de edición, capacitación, desarrollo y pruebas.',
    carpetas: ['Troncal', 'Zonal', 'BRT'],
    propias: ['transmilenio'],
    ejemploId: 'Troncal/consulta_conexiones_troncales/FeatureServer/0',
  },
  {
    clave: 'catastro_bogota',
    nombre: 'Catastro de Bogotá (ArcGIS REST)',
    portal: 'https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services',
    cobertura: 'Servicios ArcGIS REST públicos de Catastro Distrital de Bogotá (IDECA): catastro, movilidad (incluido Metro de Bogotá), ordenamiento territorial, desarrollo económico, educación, salud, social, espacio público, gestión pública, ambiente, emergencias y servicios públicos (medido el 2026-12-25).',
    limitaciones: 'Devuelve atributos tabulares sin geometría; sin nombres ni documentos de propietarios. El primer listado consulta 12 carpetas (~15 s en frío; luego sale de caché durante 1 h).',
    carpetas: ['catastro', 'movilidad', 'ordenamientoterritorial', 'desarrolloeconomico', 'educacion', 'salud', 'social', 'espaciopublico', 'gestionpublica', 'ambiente', 'emergencias', 'serviciospublicos'],
    sinSitemap: true,
    propias: ['bogota', 'distrital'],
    ejemploId: 'movilidad/metrobogota/MapServer/0',
    // Listar sus 12 carpetas a una por segundo llevaba la búsqueda general de 5 a 11 s (medido el 2026-12-25).
    soloSiNombra: /bogota|catastr/,
  },
]

// La UPME publica servicios con tildes en el nombre.
const ID_ARCGIS = /^[\p{L}\p{N}_][\p{L}\p{N}_/-]*\/(?:FeatureServer|MapServer)(?:\/\d+)?$/u

const esIdArcgis = (id: string): boolean => ID_ARCGIS.test(id) && !id.includes('..') && !id.includes('//')

const omisionDe = ({ clave, nombre }: DescriptorFuente, soloSiNombra: RegExp | undefined, { palabras, tema, fuente }: FiltroDatos): string | undefined =>
  !soloSiNombra || fuente || soloSiNombra.test(paraComparar(`${palabras ?? ''} ${tema ?? ''}`)) ? undefined : `${nombre}: no se consultó en la búsqueda general, porque su índice tarda; nombra Bogotá o repite con fuente="${clave}".`

/** Los portales ArcGIS REST públicos: búsqueda por servicio y consulta tabular paginada por capa. */
export const PORTALES_ARCGIS: ReadonlyArray<Portal<FiltroDatos, ConsultaDatos>> = SERVIDORES.map(({ carpetas, ejemploId, sinSitemap, propias, soloSiNombra, ...propios }) => {
  const descriptor: DescriptorFuente = { dominio: 'datos', capacidades: ['buscar', 'ficha'], ...propios }
  const cfg: ConfigArcgis = { descriptor, carpetas, ejemploId, sinSitemap, propias }
  return { descriptor, ejemploId, esId: esIdArcgis, noAplica: (filtro) => omisionDe(descriptor, soloSiNombra, filtro), buscar: (filtro, tramo) => buscarArcgis(cfg, filtro, tramo), leer: (id, extra) => leerArcgis(cfg, id, extra) }
})
