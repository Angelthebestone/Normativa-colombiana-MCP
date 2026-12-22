import { z } from 'zod'
import { BASE, buscar, MAXIMO, TIPOS, type Resultado } from '../../fuentes/diario_oficial/index.ts'
import { esFechaIso, fechaBogota, fechaDmy } from '../../nucleo/fecha.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { estricto, limiteDeResultados, textoNoVacio } from '../../nucleo/parse/normalizar.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'
export { GUIA } from './guia.ts'

export const TITULO = 'Buscar en el Diario Oficial (Imprenta Nacional)'

export const DESCRIPCION = 'Lista Diarios Oficiales publicados por la Imprenta Nacional (número, tipo de edición y fecha). Filtra por diario, desde/hasta o tipo+numero de norma (exige ambos; anio acota al año de la norma; sin filtros trae los últimos 100, limite hasta 50). Devuelve lista en texto plano con fecha sin articulado ni enlace estable al PDF; para texto de normas usa norma y para sentencias jurisprudencia. Más en guia://buscar_diario_oficial.'

export const schema = estricto({
  tipo: textoNoVacio('tipo').optional().describe('Tipo de norma ("ley", "decreto"…); exige numero'),
  numero: textoNoVacio('numero').optional().describe('Número de norma sin año ("2466"); exige tipo'),
  anio: z.coerce.string().optional().describe('Año de la norma ("1991"); con tipo y numero, acota a los diarios de ese año'),
  diario: textoNoVacio('diario').optional().describe('Número del diario ("53.640")'),
  desde: textoNoVacio('desde').optional().describe('Fecha inicial ("2026-09-01" o "01/09/2026")'),
  hasta: textoNoVacio('hasta').optional().describe('Fecha final ("2026-09-30" o "30/09/2026")'),
  limite: limiteDeResultados(MAXIMO, 20, `Resultados a mostrar (hasta ${MAXIMO}, defecto 20)`),
})

type Params = z.infer<typeof schema>
type Rango = { readonly desde?: string; readonly hasta?: string }

const CIERRE = 'No dice qué normas contiene cada diario ni trae texto ni PDF citable, y un vacío no prueba que la norma no exista (guia://buscar_diario_oficial).'
const DIARIO = /^\d{1,3}(?:\.?\d{3})*$/
const NOMBRES = Object.keys(TIPOS) as Array<keyof typeof TIPOS>

const enPortal = (iso: string): string => iso.split('-').reverse().join('/')

function exigirAntes(condicion: unknown, motivo: string): asserts condicion {
  exigir(condicion, `${motivo} No se consultó ningún portal.`)
}

function formatear(r: Resultado, p: Params, { desde, hasta }: Rango): string {
  const filtros = [
    p.diario && `número de diario ${p.diario}`,
    desde && `publicados desde el ${enPortal(desde)}`,
    hasta && `hasta el ${enPortal(hasta)}`,
    p.tipo && `que contienen una norma de tipo ${p.tipo} número ${p.numero}`,
  ].filter(Boolean)
  const cabecera = `Alcance: consulté la consulta pública de diarios publicados de la Imprenta Nacional (Diario Oficial).\nBúsqueda: ${filtros.join(', ') || 'sin filtros (los últimos 100 diarios publicados)'}.`
  const [primero] = r.items
  if (!primero) {
    return `${cabecera}\nLa consulta pública no lista ningún diario con esos filtros. Eso NO significa que la norma no se haya publicado: los filtros del portal son exactos y el listado solo cubre lo que la Imprenta ya publicó.\nQué comprobar: que el número de diario o de norma no traiga el año, que las fechas sean las de publicación (no las de expedición) y que el rango no esté invertido. Un diario aparece el mismo día de su publicación o el siguiente; hoy es ${enPortal(fechaBogota())}.\n${CIERRE}`
  }
  const mostrados = r.items.length
  const faltan = r.total - mostrados
  const listado = r.items.map((d, i) => `${i + 1}. Diario ${d.numero} — ${d.tipoEdicion} — ${d.fecha}`).join('\n')
  return `${cabecera}\n${r.total} diario(s) con esos filtros; se muestran ${mostrados}${faltan > 0 ? ` (los ${mostrados} más recientes: el portal los sirve de 10 en 10)` : ''}:\n${listado}\n${faltan > 0 ? `Faltan ${faltan}. ${mostrados < MAXIMO ? `Sube "limite" (hasta ${MAXIMO}) o afina` : 'Afina'} los filtros.\n` : ''}Cita: «Diario Oficial No. ${primero.numero} del ${primero.fecha}»; ábrelo por su número en ${BASE}. ${CIERRE}`
}

function tipoDelPortal(tipo: string): keyof typeof TIPOS {
  const buscado = sinTildes(tipo).toUpperCase()
  const clave = NOMBRES.find((k) => sinTildes(k) === buscado)
  exigirAntes(clave, `El Diario Oficial no tiene el tipo "${tipo}". Tipos: ${NOMBRES.map((k) => k.toLowerCase()).join(', ')}.`)
  return clave
}

function fechaDe(campo: 'desde' | 'hasta', crudo: string | undefined): string | undefined {
  if (!crudo) return undefined
  const iso = /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(crudo) ? fechaDmy(crudo) : crudo
  exigirAntes(esFechaIso(iso), `No entendí la fecha de "${campo}": «${crudo}». Escríbela como "2026-09-27" o "27/09/2026" (día/mes/año, la del calendario del portal).`)
  return iso
}

function rangoDe(p: Params): Rango {
  if (p.anio !== undefined) {
    const anio = p.anio.trim()
    exigirAntes(/^\d{4}$/.test(anio), `"anio" es el año de la norma con cuatro cifras, como "1991": «${p.anio}» no lo es.`)
    exigirAntes(p.tipo && p.numero, '"anio" acota una norma: va con "tipo" y "numero", por ejemplo tipo="decreto", numero="2663", anio="1991".')
    exigirAntes(!p.desde && !p.hasta, '"anio" ya fija las fechas de publicación: quita "desde" y "hasta", o quita "anio".')
    return { desde: `${anio}-01-01`, hasta: `${Number(anio) + 1}-01-31` }
  }
  const desde = fechaDe('desde', p.desde)
  const hasta = fechaDe('hasta', p.hasta)
  exigirAntes(
    !desde || !hasta || desde <= hasta,
    `El rango está invertido: "desde" (${desde && enPortal(desde)}) es posterior a "hasta" (${hasta && enPortal(hasta)}), y con eso el portal no devuelve nada. Cámbialos de orden.`,
  )
  return { desde, hasta }
}

export async function escribir(p: Params): Promise<string> {
  const { numero, diario, limite } = p
  const tipo = p.tipo ? tipoDelPortal(p.tipo) : undefined
  exigirAntes(
    !numero || tipo,
    `Falta "tipo": el portal ignora "numero" si no va acompañado del tipo de norma, así que la consulta devolvería los últimos 100 diarios y no lo que pides. Repite con los dos, por ejemplo tipo="ley" y numero="${numero}".`,
  )
  exigirAntes(
    !tipo || numero,
    `"tipo" solo no filtra: el portal devuelve TODOS los diarios que contienen alguna norma de ese tipo (medido: LEY son 2.167 diarios). Añade "numero" para acotar a la norma que buscas, por ejemplo tipo="${p.tipo}" y numero="2466", o quita "tipo" y busca por fechas.`,
  )
  exigirAntes(!diario || DIARIO.test(diario), `"diario" es el número de un Diario Oficial, como "53.640" o "41148": «${diario}» no lo es.`)
  const rango = rangoDe(p)
  const { desde, hasta } = rango
  return formatear(await buscar({ numero: diario, desde: desde && enPortal(desde), hasta: hasta && enPortal(hasta), tipo, numeroNorma: numero, limite }), p, rango)
}
