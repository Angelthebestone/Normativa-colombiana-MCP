import { z } from 'zod'

import { alcance } from '../../nucleo/respuesta/alcance.ts'
import { estricto, limiteDeResultados } from '../../nucleo/parse/normalizar.ts'
import { vacio } from '../../nucleo/respuesta/vacio.ts'
import * as sic from '../../fuentes/jurisprudencia/sic/index.ts'

export const TITULO = 'Buscar jurisprudencia de la SIC'

export const DESCRIPCION =
  'Providencias de la relatoría de la SIC en su sede jurisdiccional: los fallos que dicta como juez en protección ' +
  'al consumidor, competencia desleal y propiedad industrial. Son 1.820 providencias de 2009 a 2026 (1.601 ' +
  'sentencias y 219 autos, medido el 2026-12-04); NO son sus resoluciones y actos administrativos: esos se buscan ' +
  'con buscar_normas e institucion="sic". Cada resultado trae tipo de providencia, fecha, expediente, tipo de ' +
  'proceso, temas del tesauro, enlace al visor y la ref "sic:<id>" con la que leer_providencia (corte="sic") ' +
  'devuelve el texto. Sin texto se listan las más recientes. Que una providencia aparezca aquí NO la hace ' +
  'precedente y no afirma la vigencia de nada: eso se lee en su texto y se contrasta con la fuente.'

export { ANOTACIONES } from '../../servidor/anotaciones.ts'

const CLAVES_PROCESO = ['consumidor', 'competencia_desleal', 'propiedad_industrial', 'competencia_y_propiedad'] as const

// Los cuatro literales del índice, con el nombre corto que escribe el agente.
const PROCESO: Record<(typeof CLAVES_PROCESO)[number], sic.TipoProceso> = {
  consumidor: 'Acción de protección al consumidor',
  competencia_desleal: 'Proceso por competencia desleal',
  propiedad_industrial: 'Proceso por infracción de derechos de propiedad industrial',
  competencia_y_propiedad: 'Proceso por competencia desleal e infracción a derechos de propiedad industrial',
}

const CLAVES_PROVIDENCIA = ['sentencia', 'auto'] as const
const PROVIDENCIA: Record<(typeof CLAVES_PROVIDENCIA)[number], sic.TipoProvidencia> = {
  sentencia: 'Sentencia',
  auto: 'Auto',
}

export const schema = estricto({
  texto: z
    .string()
    .optional()
    .describe('Términos a buscar en el texto completo y en el tesauro, ej. "garantía". Sin texto se listan las más recientes'),
  tipo_proceso: z
    .enum(CLAVES_PROCESO)
    .optional()
    .describe(
      'consumidor: protección al consumidor; competencia_desleal; propiedad_industrial; competencia_y_propiedad: ' +
        'las dos últimas en un mismo proceso',
    ),
  tipo_providencia: z.enum(CLAVES_PROVIDENCIA).optional().describe('sentencia o auto'),
  desde: z.coerce
    .number()
    .int()
    .min(sic.ANIO_MINIMO)
    .max(sic.ANIO_MAXIMO)
    .optional()
    .describe('Año inicial del rango, de cuatro dígitos (1900–2100), ej. 2015'),
  hasta: z.coerce
    .number()
    .int()
    .min(sic.ANIO_MINIMO)
    .max(sic.ANIO_MAXIMO)
    .optional()
    .describe('Año final del rango, de cuatro dígitos (1900–2100), ej. 2026'),
  limite: limiteDeResultados(sic.TOPE_LIMITE, sic.LIMITE_POR_DEFECTO, 'Cuántas mostrar por página (hasta 20)'),
  pagina: z.coerce
    .number()
    .int()
    .min(1)
    .default(1)
    .describe('Página de resultados, desde 1. El índice pagina con from/size, así que limite y pagina cambian lo mostrado'),
})

type Params = z.infer<typeof schema>

// Cuatro temas bastan para reconocer el asunto: el tesauro repite categoría y descriptor y una lista larga tapa la ficha.
const TEMAS_VISIBLES = 4

const PARA_LEER =
  'Para leer una: leer_providencia con corte="sic" e id=<la ref sin el prefijo «sic:»> o la ref entera. ' +
  'Acepta seccion, buscar, desde y limite_caracteres.'

const SIN_PRECEDENTE =
  'Que un fallo aparezca aquí NO lo convierte en precedente ni dice si su doctrina sigue vigente: eso se lee en su texto.'

function filtrosDe(p: Params): sic.FiltrosSic {
  return {
    limite: p.limite,
    pagina: p.pagina,
    ...(p.texto === undefined ? {} : { texto: p.texto }),
    ...(p.tipo_proceso === undefined ? {} : { tipoProceso: PROCESO[p.tipo_proceso] }),
    ...(p.tipo_providencia === undefined ? {} : { tipoProvidencia: PROVIDENCIA[p.tipo_providencia] }),
    ...(p.desde === undefined ? {} : { desde: p.desde }),
    ...(p.hasta === undefined ? {} : { hasta: p.hasta }),
  }
}

function filtrosDichos(p: Params): string {
  const dichos: string[] = []
  if (p.tipo_proceso) dichos.push(`proceso «${PROCESO[p.tipo_proceso]}»`)
  if (p.tipo_providencia) dichos.push(`providencia «${PROVIDENCIA[p.tipo_providencia]}»`)
  if (p.desde !== undefined || p.hasta !== undefined) dichos.push(`años ${p.desde ?? '…'}–${p.hasta ?? '…'}`)
  return dichos.length ? `\nFiltros aplicados: ${dichos.join('; ')}.` : ''
}

function temasDe(p: sic.ProvidenciaSic): string {
  const dichos = p.temas.slice(0, TEMAS_VISIBLES).map(dichoDe)
  if (!dichos.length) return ''
  const resto = p.temas.length - dichos.length
  return `  Temas: ${dichos.join(' · ')}${resto > 0 ? ` · … y ${resto} más` : ''}\n`
}

const dichoDe = (t: sic.TemaSic): string =>
  t.restrictor === null ? `${t.categoria} › ${t.descriptor}` : `${t.categoria} › ${t.descriptor} › ${t.restrictor}`

const ficha = (p: sic.ProvidenciaSic): string =>
  `- ${p.tipoProvidencia} del ${p.fecha}, expediente ${p.expediente} — ${p.tipoProceso}\n` +
  temasDe(p) +
  `  Visor: ${p.url}\n  ref: sic:${p.id}`

function sinResultados(p: Params, total: number, uso: string): string {
  if (total > 0) {
    const paginas = Math.ceil(total / p.limite)
    return (
      `${uso}\n\nLa búsqueda tiene ${total} providencia(s) y ${paginas} página(s), así que la ${p.pagina} no existe: ` +
      `repite con pagina entre 1 y ${paginas}.`
    )
  }
  return vacio(
    `providencias de la SIC${p.texto === undefined ? '' : ` sobre "${p.texto.trim()}"`}`,
    'Prueba un término más general, otro tipo de proceso o quita el rango de años: la búsqueda mira el texto completo ' +
      'y el tesauro.',
    uso,
  )
}

export async function escribir(p: Params): Promise<string> {
  const r = await sic.buscar(filtrosDe(p))
  const uso = alcance([{ clave: 'sic_relatoria', detalle: `${r.items.length} providencia(s)` }])
  if (!r.items.length) return sinResultados(p, r.total, uso)
  const inicio = (p.pagina - 1) * p.limite + 1
  const fin = inicio + r.items.length - 1
  const paginas = Math.ceil(r.total / p.limite)
  const orden = p.texto === undefined ? ' Sin texto, van de la más reciente a la más antigua.' : ''
  return [
    uso,
    `${r.total} providencia(s) en total; se muestran ${inicio}–${fin} (página ${p.pagina} de ${paginas}).` +
      `${filtrosDichos(p)}${orden}`,
    r.items.map(ficha).join('\n'),
    fin < r.total ? `Quedan ${r.total - fin}: repite con pagina=${p.pagina + 1}.` : 'No hay más páginas.',
    PARA_LEER,
    SIN_PRECEDENTE,
  ].join('\n\n')
}
