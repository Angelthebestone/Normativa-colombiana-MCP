import { z } from 'zod'
import { BLOQUES, MERCADOS, type Pedido, PORTALES_COMERCIO, type PortalMercado, type Respuesta } from '../../fuentes/comercio/catalogo.ts'
import { decodificarRef } from '../../nucleo/dominios/pedido.ts'
import { ArgumentoInvalidoError, exigir, SIN_RED } from '../../nucleo/parse/errores.ts'
import { estricto, textoNoVacio } from '../../nucleo/parse/normalizar.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { GUIA } from './guia.ts'
import { ARANCEL_CO, importar, LINEAS_POR_PAGINA_DIAN } from './importar.ts'
import { type Consulta, escribirRespuesta, PREFIJO_REF } from './respuesta.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/contenido.ts'
export { GUIA }

export const TITULO = 'Consultar arancel y requisitos de comercio exterior'

export const DESCRIPCION =
  'Arancel, impuestos, requisitos y sanciones de un producto para exportar de Colombia a EE. UU., la UE, China, México o Brasil, o importar a Colombia (arancel de la DIAN). Exige operacion, mercado y, salvo sanciones, codigo HS de 6 a 10 dígitos; la UE, además, destino. Cada tasa sale con su vigencia y por separado: no suma ni calcula pagos. Cada bloque dice si está cubierto, en parte o no, con enlace oficial. Más en guia://comercio_exterior.'

export const schema = estricto({
  operacion: z.enum(['exportar', 'importar']).optional().describe('exportar (reglas del mercado) o importar (reglas de Colombia)'),
  mercado: z.enum(MERCADOS).optional().describe('Destino al exportar u origen al importar'),
  codigo: textoNoVacio('codigo').optional().describe('Código HS o nacional, 6 a 10 dígitos ("060311")'),
  seccion: z.enum(BLOQUES).optional().describe('Bloque (defecto arancel)'),
  destino: textoNoVacio('destino').optional().describe('Solo UE: Estado de destino en dos letras ("DE")'),
  pagina: z.coerce.number().int().optional().describe('Página de líneas o de texto (1 o más)'),
  ref: textoNoVacio('ref').optional().describe('ref de una respuesta anterior: repite esa consulta'),
})

export type Parametros = z.infer<typeof schema>

const ORIGEN_SANCIONES_CO = { nombre: 'Gestor Normativo de Función Pública', clave: 'gestor', idioma: 'español' }
const LINEAS_POR_PAGINA = 5
const PAGINA_MAXIMA = 100
const ESTADOS_UE: ReadonlyArray<string> = ['AT', 'BE', 'BG', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'HU', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PL', 'PT', 'RO', 'SE', 'SI', 'SK']

function codigoDe(crudo: string | undefined, obligatorio: boolean): string | undefined {
  const codigo = crudo?.replace(/[\s.]/g, '')
  if (!codigo) {
    exigir(!obligatorio, `Falta "codigo": el código del producto, de 6 a 10 dígitos (ej. "060311"). ${SIN_RED}`)
    return undefined
  }
  exigir(/^\d{6,10}$/.test(codigo), `"codigo" admite de 6 a 10 dígitos y llegó «${crudo}». ${SIN_RED}`)
  return codigo
}

function destinoDe(p: Parametros, consulta: Pick<Consulta, 'operacion' | 'mercado' | 'seccion'>): string | undefined {
  const destino = p.destino?.trim().toUpperCase()
  const pideDestino = consulta.operacion === 'exportar' && consulta.mercado === 'ue' && consulta.seccion !== 'sanciones'
  if (!pideDestino) {
    exigir(!destino, `"destino" solo se usa al exportar a la UE (arancel, impuestos o requisitos). ${SIN_RED}`)
    return undefined
  }
  exigir(destino, `Falta "destino": en la UE los impuestos y requisitos los fija cada Estado. Admite: ${ESTADOS_UE.join(', ')}. ${SIN_RED}`)
  exigir(ESTADOS_UE.includes(destino), `"destino": «${p.destino}» no es un Estado de la UE. Admite: ${ESTADOS_UE.join(', ')}. ${SIN_RED}`)
  return destino
}

function consultaDe(p: Parametros): Consulta {
  const { operacion, mercado } = p
  exigir(operacion, `Falta "operacion": exportar o importar. ${SIN_RED}`)
  exigir(mercado, `Falta "mercado": ${MERCADOS.join(', ')}. ${SIN_RED}`)
  const seccion = p.seccion ?? 'arancel'
  const pagina = p.pagina ?? 1
  exigir(pagina >= 1 && pagina <= PAGINA_MAXIMA, `"pagina" admite de 1 a ${PAGINA_MAXIMA} y llegó ${pagina}. ${SIN_RED}`)
  const codigo = codigoDe(p.codigo, seccion !== 'sanciones')
  exigir(seccion !== 'sanciones' || !p.codigo, `Las sanciones no dependen del código: repite sin "codigo". ${SIN_RED}`)
  return { operacion, mercado, seccion, pagina, codigo, destino: destinoDe(p, { operacion, mercado, seccion }) }
}

function consultaDeRef(p: Parametros): Consulta {
  const otros = (['operacion', 'mercado', 'codigo', 'seccion', 'destino', 'pagina'] as const).filter((k) => p[k] !== undefined)
  exigir(!otros.length, `Con "ref" no van «${otros.join('», «')}»: la ref ya los trae. ${SIN_RED}`)
  const { id } = decodificarRef(p.ref!, { dominio: 'comercio_exterior', fuentes: new Map([[PREFIJO_REF, (v: string) => v.split('.').length === 6]]), ejemplo: `${PREFIJO_REF}:exportar.ue.arancel.060311.DE.1:<control>` })
  const [operacion, mercado, seccion, codigo, destino, pagina] = id.split('.')
  const leida = schema.safeParse({ operacion, mercado, seccion, codigo: codigo === '-' ? undefined : codigo, destino: destino === '-' ? undefined : destino, pagina })
  if (!leida.success) throw new ArgumentoInvalidoError(`La ref «${p.ref}» no describe una consulta válida. ${SIN_RED}`)
  return consultaDe(leida.data)
}

async function exportar(c: Consulta, portal: PortalMercado, { desde, cuantos }: { readonly desde: number; readonly cuantos: number }): Promise<Respuesta> {
  if (!activa(portal.descriptor.clave)) throw new ArgumentoInvalidoError(avisoApagada(portal.descriptor.clave, portal.descriptor.nombre))
  if (c.seccion === 'sanciones') return portal.sanciones({ desde, cuantos })
  const pedido: Pedido = { codigo: c.codigo!, destino: c.destino, desde, cuantos }
  return portal[c.seccion](pedido)
}

type Pagina = { readonly origen: { readonly nombre: string; readonly clave: string; readonly idioma: string }; readonly respuesta: Respuesta; readonly desde: number; readonly tamano: number }

async function pagina(c: Consulta): Promise<Pagina> {
  const portal = PORTALES_COMERCIO[c.mercado]
  if (c.operacion === 'importar') {
    const tamano = c.seccion === 'sanciones' ? 1 : LINEAS_POR_PAGINA_DIAN
    const desde = (c.pagina - 1) * tamano
    const respuesta = await importar({ seccion: c.seccion, codigo: c.codigo ?? '', mercado: c.mercado, desde })
    const arancel = { nombre: ARANCEL_CO.descriptor.nombre, clave: 'arancel', idioma: 'español' }
    return { origen: c.seccion === 'sanciones' ? ORIGEN_SANCIONES_CO : arancel, respuesta, desde, tamano }
  }
  const tamano = c.seccion === 'sanciones' ? 1 : (portal.porPagina?.[c.seccion] ?? LINEAS_POR_PAGINA)
  const desde = (c.pagina - 1) * tamano
  const respuesta = await exportar(c, portal, { desde, cuantos: tamano })
  const { nombre, clave } = portal.descriptor
  return { origen: { nombre, clave, idioma: portal.idioma }, respuesta, desde, tamano }
}

export async function escribir(p: Parametros): Promise<string> {
  const c = p.ref === undefined ? consultaDe(p) : consultaDeRef(p)
  const { origen, respuesta, desde } = await pagina(c)
  return escribirRespuesta(c, origen, respuesta, desde)
}

// Más páginas que estas no se piden solas: cada una puede costar varias peticiones al portal.
const PAGINAS_A_GUARDAR = 5

const argumentosDe = ({ operacion, mercado, seccion, codigo, destino }: Consulta): string =>
  JSON.stringify({ operacion, mercado, seccion, codigo, destino, pagina: 2 })

/** La consulta de una ref entera, para guardarla: todas sus líneas si caben en 5 páginas; si no, la primera y cómo pedir el resto. */
export async function escribirCompleto(ref: string): Promise<string> {
  const c = { ...consultaDeRef(schema.parse({ ref })), pagina: 1 }
  const primera = await pagina(c)
  const { origen, respuesta, tamano } = primera
  if (respuesta.tipo !== 'hallado') return escribirRespuesta(c, origen, respuesta, 0)
  const paginas = Math.ceil(respuesta.total / tamano)
  if (paginas > PAGINAS_A_GUARDAR) {
    return `${escribirRespuesta(c, origen, respuesta, 0)}\nEste fichero trae la página 1 de ${paginas}: pide las demás a comercio_exterior con ${argumentosDe(c)} y los números siguientes (la ref no admite pagina).`
  }
  const lineas = [...respuesta.lineas]
  for (let n = 2; n <= paginas; n++) {
    const siguiente = (await pagina({ ...c, pagina: n })).respuesta
    if (siguiente.tipo === 'hallado') lineas.push(...siguiente.lineas)
  }
  return escribirRespuesta(c, origen, { ...respuesta, lineas }, 0)
}
