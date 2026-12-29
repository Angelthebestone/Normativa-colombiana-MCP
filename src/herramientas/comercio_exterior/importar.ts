import { type Bloque, type Estado, type Linea, type Mercado, NOMBRE_DE_MERCADO, noCubierto, type Respuesta } from '../../fuentes/comercio/catalogo.ts'
import { PORTALES_DATOS } from '../../fuentes/datos/catalogo.ts'
import type { Registro } from '../../nucleo/dominios/portal.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { sancionesColombia } from './sanciones_colombia.ts'

export const ARANCEL_CO = PORTALES_DATOS.find((p) => p.descriptor.clave === 'arancel')!

const VUCE = 'https://www.vuce.gov.co/'
const LINEA_NACIONAL = 10
const TOPE_SUBPARTIDAS = 500
// Cada línea cuesta varias peticiones a la DIAN: se leen pocas por página.
export const LINEAS_POR_PAGINA_DIAN = 3

// Ningún bloque al importar está completo: se dice qué deja fuera cada uno.
const LO_QUE_FALTA: Readonly<Record<'arancel' | 'impuestos', string>> = {
  arancel: 'Lo que publica el arancel de la DIAN; las preferencias por origen y las medidas de defensa comercial no se comprueban.',
  impuestos: 'Solo el IVA de importación que publica la DIAN; el impuesto al consumo y otros tributos no se consultan.',
}

async function codigosNacionales(codigo: string): Promise<ReadonlyArray<string>> {
  if (codigo.length === LINEA_NACIONAL) return [codigo]
  const pagina = await ARANCEL_CO.buscar({ palabras: codigo }, { desde: 0, cuantos: TOPE_SUBPARTIDAS })
  return pagina.registros.map((r) => r.id).filter((id) => id.length === LINEA_NACIONAL && id.startsWith(codigo))
}

const lineaDe = (r: Registro, etiquetas: ReadonlyArray<string>): Linea => ({
  titulo: r.titulo,
  datos: r.datos.filter(([etiqueta]) => etiqueta !== 'Código' && !etiquetas.includes(etiqueta)),
  enlace: r.enlace,
})

async function deLaDian(bloque: 'arancel' | 'impuestos', codigo: string, mercado: Mercado, desde: number): Promise<Respuesta> {
  if (!activa('arancel')) throw new ArgumentoInvalidoError(avisoApagada('arancel', ARANCEL_CO.descriptor.nombre))
  const codigos = await codigosNacionales(codigo)
  const lineas: Linea[] = []
  for (const id of codigos.slice(desde, desde + LINEAS_POR_PAGINA_DIAN)) {
    const registro = await ARANCEL_CO.leer(id, { tramo: { desde: 0, cuantos: 1 } })
    if (registro) lineas.push(lineaDe(registro, bloque === 'impuestos' ? ['Gravamen importaciones'] : []))
  }
  if (!codigos.length || (!lineas.length && desde === 0)) {
    return { tipo: 'codigo_inexistente', detalle: `La DIAN no publica ninguna subpartida de 10 dígitos para ${codigo}.`, enlace: ARANCEL_CO.descriptor.portal }
  }
  const notas = [`No se comprobaron preferencias por origen (si aplica algún acuerdo comercial con ${NOMBRE_DE_MERCADO[mercado]}) ni medidas de defensa comercial.`]
  const estado: Estado = { tipo: 'parcial', motivo: LO_QUE_FALTA[bloque], enlace: ARANCEL_CO.descriptor.portal }
  return { tipo: 'hallado', estado, lineas, total: codigos.length, notas, compacta: true }
}

type Importacion = { readonly seccion: Bloque; readonly codigo: string; readonly mercado: Mercado; readonly desde: number }

/** Lo que rige al importar a Colombia; el origen solo cambia las advertencias. */
export async function importar({ seccion, codigo, mercado, desde }: Importacion): Promise<Respuesta> {
  if (seccion === 'arancel' || seccion === 'impuestos') return deLaDian(seccion, codigo, mercado, desde)
  if (seccion === 'requisitos') return noCubierto('Los requisitos, permisos y registros de importación dependen del producto y de la entidad competente y no se consultan aquí.', VUCE)
  return sancionesColombia(desde)
}
