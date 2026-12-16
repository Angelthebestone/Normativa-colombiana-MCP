/**
 * Composición del catálogo único: junta los descriptores de cada dominio, los valida al arrancar y decide
 * qué herramientas se registran. Las reglas viven en `nucleo/dominios/`; aquí solo se enchufan los catálogos.
 */
import { DESCRIPTORES_CONTRATACION } from './fuentes/contratacion/catalogo.ts'
import { DESCRIPTORES_DIARIO } from './fuentes/diario_oficial/catalogo.ts'
import { DESCRIPTORES_JURISPRUDENCIA } from './fuentes/jurisprudencia/catalogo.ts'
import { anexoDeCobertura, clavesDeInstitucion, descriptoresDeNorma } from './fuentes/normas/catalogo.ts'
import { textoDeCatalogo, validarCatalogo } from './nucleo/dominios/catalogo.ts'
import { lineaDeOmision, omisionDe, type Omision } from './nucleo/dominios/controles.ts'
import { DOMINIOS_REGISTRADOS, HERRAMIENTA_DE_DOMINIO, type DescriptorFuente, type DominioRegistrado } from './nucleo/dominios/tipos.ts'
import { activaComoFuente, NOMBRE_FUENTE } from './nucleo/respuesta/alcance.ts'

export const DESCRIPTORES: ReadonlyArray<DescriptorFuente> = [
  ...descriptoresDeNorma(),
  ...DESCRIPTORES_JURISPRUDENCIA,
  ...DESCRIPTORES_DIARIO,
  ...DESCRIPTORES_CONTRATACION,
]

/** Lo que el servidor sabe encender o apagar: las claves de FUENTES y las de `institucion`. */
export const CLAVES_REGISTRADAS: ReadonlySet<string> = new Set([
  ...Object.keys(NOMBRE_FUENTE).filter((k) => k !== 'sectorial'),
  ...clavesDeInstitucion(),
])

export const validarAlArrancar = (): void => validarCatalogo(DESCRIPTORES, CLAVES_REGISTRADAS)

const fuentesDe = (dominio: DominioRegistrado): ReadonlyArray<string> =>
  DESCRIPTORES.filter((d) => d.dominio === dominio).map((d) => d.clave)

export const OMISIONES: ReadonlyArray<Omision> = DOMINIOS_REGISTRADOS.map((d) => omisionDe(d, fuentesDe(d))).filter(
  (o) => o !== undefined,
)

const omitidas = new Set(OMISIONES.map((o) => o.herramienta))

export const herramientaActiva = (nombre: string): boolean => !omitidas.has(nombre)

export const HERRAMIENTAS_ACTIVAS: ReadonlyArray<string> = DOMINIOS_REGISTRADOS.map((d) => HERRAMIENTA_DE_DOMINIO[d]).filter(
  herramientaActiva,
)

export const lineasDeOmision = (): ReadonlyArray<string> => OMISIONES.map(lineaDeOmision)

export function catalogoDeFuentes(): string {
  return textoDeCatalogo({
    descriptores: DESCRIPTORES,
    activa: activaComoFuente,
    herramientaDe: (d) => {
      const registrado = DOMINIOS_REGISTRADOS.find((r) => r === d)
      const herramienta = registrado ? HERRAMIENTA_DE_DOMINIO[registrado] : undefined
      return herramienta && herramientaActiva(herramienta) ? herramienta : undefined
    },
    anexo: anexoDeCobertura(),
  })
}
