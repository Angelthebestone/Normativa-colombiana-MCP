import { z } from 'zod'

import { estricto, limiteDeResultados, textoNoVacio } from '../../nucleo/parse/normalizar.ts'
import { BASE, MAXIMO, TIPOS, buscar, fechaPortal, type Resultado } from '../../fuentes/diario_oficial/index.ts'
import { fechaBogota } from '../../nucleo/fecha.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'

export { GUIA } from './guia.ts'

export const TITULO = 'Buscar en el Diario Oficial (Imprenta Nacional)'

export const DESCRIPCION =
  'Lista Diarios Oficiales publicados por la Imprenta Nacional (número, tipo de edición y fecha). ' +
  'Filtra por diario, desde/hasta o tipo+numero de norma (exige ambos; anio acota al año de la norma; sin filtros trae los últimos 100, limite hasta 50). ' +
  'Devuelve lista en texto plano con fecha sin articulado ni enlace estable al PDF; para texto de normas usa norma y para sentencias jurisprudencia. Más en guia://buscar_diario_oficial.'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'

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

const hoy = (): string => fechaBogota().split('-').reverse().join('/')

function conQue(p: Params, desde: string | null, hasta: string | null): string {
  const partes: string[] = []
  if (p.diario) partes.push(`número de diario ${p.diario.trim()}`)
  if (desde) partes.push(`publicados desde el ${desde}`)
  if (hasta) partes.push(`hasta el ${hasta}`)
  if (p.tipo) partes.push(`que contienen una norma de tipo ${p.tipo}${p.numero ? ` número ${p.numero.trim()}` : ''}`)
  return partes.length ? partes.join(', ') : 'sin filtros (los últimos 100 diarios publicados)'
}

function formatear(r: Resultado, p: Params, fechas: { desde: string | null; hasta: string | null }): string {
  const filtros = conQue(p, fechas.desde, fechas.hasta)
  const cabecera =
    'Alcance: consulté la consulta pública de diarios publicados de la Imprenta Nacional (Diario Oficial).\n' +
    `Búsqueda: ${filtros}.`

  if (!r.total) {
    return (
      `${cabecera}\n` +
      `La consulta pública no lista ningún diario con esos filtros. Eso NO significa que la norma no se haya ` +
      `publicado: los filtros del portal son exactos y el listado solo cubre lo que la Imprenta ya publicó.\n` +
      `Qué comprobar: que el número de diario o de norma no traiga el año, que las fechas sean las de ` +
      `publicación (no las de expedición) y que el rango no esté invertido. Un diario aparece el mismo día de su ` +
      `publicación o el siguiente; hoy es ${hoy()}.\n` +
      CIERRE
    )
  }

  const mostrados = r.items.length
  const listado = r.items
    .map((d, i) => `${i + 1}. Diario ${d.numero} — ${d.tipoEdicion} — ${d.fecha}`)
    .join('\n')

  return (
    `${cabecera}\n` +
    `${r.total} diario(s) con esos filtros; se muestran ${mostrados}` +
    `${mostrados < r.total ? ` (los ${mostrados} más recientes: el portal los sirve de 10 en 10)` : ''}:\n` +
    `${listado}\n` +
    (mostrados < r.total ? `Faltan ${r.total - mostrados}. Sube "limite" (hasta ${MAXIMO}) o afina los filtros.\n` : '') +
    `Cita: «Diario Oficial No. ${r.items[0]!.numero} del ${r.items[0]!.fecha}»; ábrelo por su número en ${BASE}. ` +
    CIERRE
  )
}

// Una línea por respuesta; lo que no dice el listado y por qué el PDF no es citable está en la guía.
const CIERRE =
  'No dice qué normas contiene cada diario ni trae texto ni PDF citable, y un vacío no prueba que la norma no exista ' +
  '(guia://buscar_diario_oficial).'

// Un argumento que no se puede cumplir es un error (isError), como en las otras herramientas, y no sale a la red.
const noConsultado = (texto: string): ArgumentoInvalidoError => new ArgumentoInvalidoError(`${texto} No se consultó ningún portal.`)

const DIARIO = /^\d{1,3}(?:\.?\d{3})*$/

function tipoDelPortal(tipo: string): keyof typeof TIPOS {
  const buscado = sinTildes(tipo).trim().toUpperCase()
  const clave = (Object.keys(TIPOS) as Array<keyof typeof TIPOS>).find((k) => sinTildes(k) === buscado)
  if (clave) return clave
  throw new ArgumentoInvalidoError(`El Diario Oficial no tiene el tipo "${tipo}". Tipos: ${Object.keys(TIPOS).map((k) => k.toLowerCase()).join(', ')}.`)
}

function fechaDe(campo: 'desde' | 'hasta', crudo: string | undefined): string | null {
  if (!crudo) return null
  const valor = fechaPortal(crudo)
  if (valor) return valor
  throw noConsultado(
    `No entendí la fecha de "${campo}": «${crudo}». Escríbela como "2026-09-27" o "27/09/2026" (día/mes/año, la del calendario del portal).`,
  )
}

// Una norma se publica en su año o, si es de fin de año, en enero del siguiente (medido: Decreto 2663 de 1991, Diario 40183).
function rangoDelAnio(p: Params, anio: string): { desde: string; hasta: string } {
  if (!/^\d{4}$/.test(anio.trim())) throw noConsultado(`"anio" es el año de la norma con cuatro cifras, como "1991": «${anio}» no lo es.`)
  if (!p.tipo || !p.numero) throw noConsultado('"anio" acota una norma: va con "tipo" y "numero", por ejemplo tipo="decreto", numero="2663", anio="1991".')
  if (p.desde || p.hasta) throw noConsultado('"anio" ya fija las fechas de publicación: quita "desde" y "hasta", o quita "anio".')
  const a = Number(anio.trim())
  return { desde: `01/01/${a}`, hasta: `31/01/${a + 1}` }
}

function rangoDe(p: Params): { desde: string | null; hasta: string | null } {
  if (p.anio !== undefined) return rangoDelAnio(p, p.anio)
  const desde = fechaDe('desde', p.desde)
  const hasta = fechaDe('hasta', p.hasta)
  if (desde && hasta && anioMesDia(desde) > anioMesDia(hasta)) {
    throw noConsultado(
      `El rango está invertido: "desde" (${desde}) es posterior a "hasta" (${hasta}), y con eso el portal no devuelve nada. Cámbialos de orden.`,
    )
  }
  return { desde, hasta }
}

export async function escribir(p: Params): Promise<string> {
  const tipo = p.tipo ? tipoDelPortal(p.tipo) : undefined
  // Medido: número sin tipo es ignorado por el portal (devuelve los mismos 100 diarios sin filtro).
  if (p.numero && !p.tipo) {
    throw noConsultado(
      `Falta "tipo": el portal ignora "numero" si no va acompañado del tipo de norma, así que la consulta ` +
        `devolvería los últimos 100 diarios y no lo que pides. Repite con los dos, por ejemplo ` +
        `tipo="ley" y numero="${p.numero.trim()}".`,
    )
  }
  if (p.tipo && !p.numero) {
    throw noConsultado(
      `"tipo" solo no filtra: el portal devuelve TODOS los diarios que contienen alguna norma de ese tipo ` +
        `(medido: LEY son 2.167 diarios). Añade "numero" para acotar a la norma que buscas, por ejemplo ` +
        `tipo="${p.tipo}" y numero="2466", o quita "tipo" y busca por fechas.`,
    )
  }

  if (p.diario?.trim() && !DIARIO.test(p.diario.trim())) {
    throw noConsultado(`"diario" es el número de un Diario Oficial, como "53.640" o "41148": «${p.diario}» no lo es.`)
  }
  const { desde, hasta } = rangoDe(p)

  const r = await buscar(
    {
      ...(p.diario?.trim() ? { numero: p.diario.trim() } : {}),
      ...(desde ? { desde } : {}),
      ...(hasta ? { hasta } : {}),
      ...(tipo ? { tipo } : {}),
      ...(p.numero?.trim() ? { numeroNorma: p.numero.trim() } : {}),
      limite: p.limite,
    },
  )
  return formatear(r, p, { desde, hasta })
}

const anioMesDia = (f: string): number => Number(`${f.slice(6)}${f.slice(3, 5)}${f.slice(0, 2)}`)
