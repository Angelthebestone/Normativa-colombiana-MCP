import { PORTALES_COMERCIO } from './fuentes/comercio/catalogo.ts'
import { DESCRIPTORES_CONTRATACION } from './fuentes/contratacion/catalogo.ts'
import { PORTALES_DATOS } from './fuentes/datos/catalogo.ts'
import { DESCRIPTORES_DIARIO } from './fuentes/diario_oficial/index.ts'
import { PORTALES_EMPRESA } from './fuentes/empresa/catalogo.ts'
import { DESCRIPTORES_JURISPRUDENCIA } from './fuentes/jurisprudencia/catalogo.ts'
import { anexoDeCobertura, descriptoresDeNorma } from './fuentes/normas/catalogo.ts'
import { DESCRIPTORES_PROYECTOS } from './fuentes/proyectos/index.ts'
import { PORTALES_PERSONA } from './fuentes/persona/catalogo.ts'
import { textoDeCatalogo, omisionDe, omisionDeDescargar } from './nucleo/dominios/controles.ts'
import { DOMINIOS, HERRAMIENTA_DE_DOMINIO, type DescriptorFuente } from './nucleo/dominios/portal.ts'
import { apagadas, CLAVES } from './nucleo/respuesta/alcance.ts'

export const DESCRIPTORES: ReadonlyArray<DescriptorFuente> = [
  ...descriptoresDeNorma(),
  ...Object.values(DESCRIPTORES_PROYECTOS),
  ...DESCRIPTORES_JURISPRUDENCIA,
  ...DESCRIPTORES_DIARIO,
  ...DESCRIPTORES_CONTRATACION,
  ...[...PORTALES_EMPRESA, ...PORTALES_PERSONA, ...PORTALES_DATOS, ...Object.values(PORTALES_COMERCIO)].map((p) => p.descriptor),
]

export const CLAVES_REGISTRADAS: ReadonlySet<string> = new Set(CLAVES)

const nombres = new Map(DESCRIPTORES.map((d) => [d.clave, d.nombre]))

export const FUENTES_APAGADAS: ReadonlyArray<string> = apagadas((k) => nombres.get(k) ?? k)

const porDominio = DOMINIOS.map((d) => [HERRAMIENTA_DE_DOMINIO[d], omisionDe(d, DESCRIPTORES.filter((f) => f.dominio === d).map((f) => f.clave))] as const)
// Sin ninguna herramienta de la que traer documentos, `descargar` no tiene nada que hacer.
const sinNadaQueDescargar = porDominio.every(([, omision]) => omision !== undefined) ? 'descargar (sin ninguna herramienta activa)' : undefined
const omisiones = new Map<string, string | undefined>([...porDominio, ['descargar', omisionDeDescargar() ?? sinNadaQueDescargar]])

export const OMISIONES: ReadonlyArray<string> = [...omisiones.values()].filter((o) => o !== undefined)

export const herramientaActiva = (nombre: string): boolean => omisiones.get(nombre) === undefined

export const HERRAMIENTAS_ACTIVAS: ReadonlyArray<string> = [...omisiones.keys()].filter(herramientaActiva)

export const catalogoDeFuentes = (): string => textoDeCatalogo(DESCRIPTORES, herramientaActiva, anexoDeCobertura())
