/** `buscar_jurisprudencia_consejo_estado`: providencias de SAMAI, con su radicado. */
import type { ToolAnnotations } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'

import { estricto } from '../nucleo/normalizar.ts'
import { alcance } from '../nucleo/alcance.ts'
import { componentes, radicadoOMuere } from '../nucleo/citas/index.ts'
import { ArgumentoInvalidoError } from '../nucleo/parse/errores.ts'
import { sinTildes } from '../nucleo/parse/texto.ts'
import { vacio } from '../nucleo/vacio.ts'
import * as consejo from '../fuentes/jurisprudencia/consejoestado/index.ts'



/** Radicados ya devueltos de la última búsqueda en el Consejo de Estado, con la página en que salieron. */
const memoriaCE: { clave: string; paginas: Map<string, number> } = { clave: '', paginas: new Map() }

export const TITULO = 'Buscar jurisprudencia del Consejo de Estado'

export const DESCRIPCION =
  'Providencias tituladas del Consejo de Estado, el supremo de lo contencioso administrativo (nulidad y ' +
  'restablecimiento, contratación estatal, nulidad electoral, reparación directa, conceptos de la Sala de ' +
  'Consulta). Para la Corte Constitucional usa buscar_jurisprudencia; para la Suprema, ' +
  'buscar_jurisprudencia_suprema. Cada resultado trae el problema ' +
  'jurídico y su respuesta, el enlace a la ficha en SAMAI y el token con el que leer_providencia ' +
  '(corte="consejo_estado") devuelve el texto. ' +
  'CÓMO BUSCA: con exacto=true (activado) busca la FRASE EXACTA y, si no aparece, se amplía solo a OR ' +
  'avisándolo; en modo OR el número de páginas mide el corpus, no la pertinencia. Avanza con pagina; limite ' +
  'recorta DENTRO de la página y lo que deja fuera no sale en la siguiente. ' +
  'Con radicado (23 dígitos, con o sin guiones) va directo al proceso: descompone los dígitos y devuelve las ' +
  'providencias TITULADAS de ese radicado, sin paginar.'

export const ANOTACIONES: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
}

const esquema = z.object({
  texto: z
    .string()
    .optional()
    .describe('Términos a buscar, ej. "nulidad electoral", "liquidación del contrato". Obligatorio si no das radicado'),
  radicado: z
    .string()
    .optional()
    .describe(
      'Radicado judicial de 23 dígitos, con o sin guiones (11001-03-28-000-2022-00132-00). Busca las ' +
        'providencias TITULADAS de ese proceso y no usa texto, exacto, pagina ni limite'
    ),
  exacto: z
    .boolean()
    .default(true)
    .describe(
      'Frase exacta en SAMAI (activado); si no aparece, se amplía solo a OR con aviso. Ponlo en false para ' +
        'ampliar a propósito.'
    ),
  pagina: z.coerce
    .number()
    .int()
    .min(1)
    .default(1)
    .describe(
      'Página de resultados, desde 1. SAMAI pagina en bloques de ~10 y no admite un desplazamiento libre, ' +
        'por eso aquí se pide la página y no el "desde" del resto de herramientas.'
    ),
  limite: z.coerce.number().int().min(1).max(10).default(5).describe('Cuántas mostrar de la página (hasta 10)'),
})

export const schema = estricto(esquema.shape)

type Params = z.infer<typeof esquema>

/** Lo inyectable para probar sin red. */
type Deps = { buscar?: typeof consejo.buscar; porRadicado?: typeof consejo.porRadicado }

/** O un término, o un radicado: con los dos no hay forma de saber qué se pidió. */
export async function escribir(p: Params, deps: Deps = {}): Promise<string> {
  if (p.radicado && p.texto) {
    throw new ArgumentoInvalidoError('Usa texto o radicado, no los dos: con los dos no sé cuál buscar.')
  }
  if (p.radicado) return porRadicado(p.radicado, deps)
  if (!p.texto) throw new ArgumentoInvalidoError('Indica texto a buscar o un radicado judicial de 23 dígitos.')
  return porTexto({ ...p, texto: p.texto }, deps)
}

/**
 * Lo ya devuelto de ESTA búsqueda, para marcar repetidas: SAMAI pagina por
 * titulación y no por caso, así que el radicado 25000233600020190090701 sale en
 * la página 1 y otra vez en la 2 con otras tesis, y quien suma páginas cuenta el
 * mismo precedente dos veces. Desde una sola página no hay forma de saberlo. Solo
 * la última búsqueda, que es como se pagina: cambiar de término vacía la memoria
 * en vez de acumularla toda la sesión.
 */
function repetidasDe(
  texto: string,
  items: ReadonlyArray<consejo.Providencia>,
  pagina: number,
): Map<string, number> {
  const clave = sinTildes(texto).toLowerCase().trim()
  if (memoriaCE.clave !== clave) {
    memoriaCE.clave = clave
    memoriaCE.paginas.clear()
  }
  const repetidos = new Map<string, number>()
  for (const p of items) {
    const antes = memoriaCE.paginas.get(p.radicado)
    if (antes !== undefined && antes !== pagina) repetidos.set(p.radicado, antes)
    else if (antes === undefined) memoriaCE.paginas.set(p.radicado, pagina)
  }
  return repetidos
}

async function porTexto(p: Params & { texto: string }, deps: Deps): Promise<string> {
  const { texto, pagina, limite, exacto } = p
  const r = await (deps.buscar ?? consejo.buscar)(texto, limite, pagina, exacto)

  const repetidos = repetidasDe(texto, r.items, r.pagina)

  if (!r.items.length) {
    return vacio(
      `providencias del Consejo de Estado sobre "${texto}" en la página ${r.pagina}`,
      r.paginas > 0
        ? `La búsqueda tiene ${r.paginas} página(s): pide una entre 1 y ${r.paginas}.`
        : 'Prueba con un término más general.'
    )
  }
  // Sentencia y salvamento, o dos tesis de la misma providencia, llegan como
  // entradas distintas del mismo radicado en la misma página: repetían entera la
  // cabecera del proceso, así que se agrupan por radicado.
  const grupos = agrupar(r.items)
  const documentos = r.items.length
  const radicados = grupos.size
  const conToken = r.items.some((p) => p.token)

  return (
    `${alcance([{ clave: 'consejo', detalle: `${documentos} providencia(s)` }])}\n\n` +
      `Página ${r.pagina} de ${r.paginas}${exacto && !r.ampliada ? ' (con la frase exacta)' : ''} en el Consejo de Estado; ` +
      (documentos === radicados
        ? `se muestran ${documentos} providencia(s).\n`
        : `se muestran ${documentos} documento(s) de ${radicados} radicado(s).\n`) +
      // Lo dice la fuente según el modo: el aviso de OR solo acompaña a una búsqueda hecha en OR.
      `${r.nota ? `${r.nota}\n` : ''}\n` +
      fichas(grupos, repetidos) +
      (r.pagina < r.paginas ? `\n\nHay más: repite con pagina=${r.pagina + 1}.` : '') +
      // Solo cuando hay repetidas: en una página sin ellas el aviso no informa de nada.
      (repetidos.size
        ? `\n\nUNA PROVIDENCIA PUEDE REPETIRSE ENTRE PÁGINAS: ${repetidos.size} de estos ${radicados} radicado(s) ` +
          `ya se devolvieron en páginas anteriores de esta misma búsqueda y van marcados arriba. SAMAI pagina por ` +
          `problema jurídico y no por caso, así que ${radicados - repetidos.size} son nuevos.`
        : '') +
      (conToken
        ? `\n\nPara leer una: leer_providencia con corte="consejo_estado" y token=<token de la entrada>; en el ` +
          `navegador, ${consejo.enlaceProvidencia('<token>')}`
        : '') +
      `\n\nLa fecha que se muestra es la del PROCESO, no la de la providencia: esa se lee en su texto. ` +
      `LOS TOKENS CADUCAN EN UNA HORA: sirven para leer, no para citar. Para citar usa el radicado, que es ` +
      `lo que se pega en ${consejo.BUSCADOR}.`
  )
}

/** Las providencias agrupadas por radicado, en el orden en que aparecieron. */
function agrupar(items: ReadonlyArray<consejo.Providencia>): Map<string, consejo.Providencia[]> {
  const porRadicado = new Map<string, consejo.Providencia[]>()
  for (const p of items) {
    const docs = porRadicado.get(p.radicado)
    if (docs) docs.push(p)
    else porRadicado.set(p.radicado, [p])
  }
  return porRadicado
}

/**
 * Una ficha por radicado: la cabecera del proceso una vez y, debajo, la tesis de
 * cada documento con su token. El token es la única vía al texto —la ficha pide
 * una verificación anti-robot— y caduca en una hora, así que cómo leerlo se
 * explica una sola vez en el pie, no por entrada.
 */
function fichas(
  grupos: ReadonlyMap<string, ReadonlyArray<consejo.Providencia>>,
  repetidos: ReadonlyMap<string, number>,
): string {
  const bloques: string[] = []
  for (const [radicado, suyos] of grupos) {
    const [primero] = suyos
    if (!primero) continue
    const yaSalio = repetidos.get(radicado)
    const lineas = [
      `- ${primero.radicado}${primero.clase ? ` (${primero.clase})` : ''}` +
        (yaSalio ? ` — REPETIDA: ya salió en la página ${yaSalio} con otras tesis; no la cuentes dos veces` : ''),
      primero.fecha ? `  Fecha del proceso: ${primero.fecha}` : '',
      primero.sala ? `  Sala: ${primero.sala}` : '',
      primero.ponente ? `  Ponente: ${primero.ponente}` : '',
      primero.actor || primero.demandado ? `  ${primero.actor} contra ${primero.demandado || '(sin demandado)'}` : '',
      `  Ficha del proceso: ${primero.url}`,
      ...suyos.flatMap((d) => [
        d.token ? `  token: ${d.token}` : '',
        ...d.titulaciones.map(
          (t) =>
            `  · Problema jurídico: ${t.problema.slice(0, 400)}` +
            (t.respuesta ? `\n    Respuesta: ${t.respuesta}` : '') +
            (t.nota ? `\n    Nota de relatoría: ${t.nota.slice(0, 300)}` : ''),
        ),
      ]),
    ]
    bloques.push(lineas.filter(Boolean).join('\n'))
  }
  return bloques.join('\n\n')
}

/**
 * Un radicado de 23 dígitos: sus providencias tituladas en SAMAI, sin paginar.
 * El vacío de `porRadicado` es legítimo y tiene tres lecturas —solo se titula
 * una parte, el proceso puede existir, y el estado procesal no está aquí—, así
 * que se dicen juntas: por separado, cada una se lee como «no existe».
 */
async function porRadicado(pedido: string, deps: Deps): Promise<string> {
  const r = radicadoOMuere(pedido)
  const cab = [`Radicado ${r.formateado}`, componentes(r)].join('\n')

  // La Corte Suprema no está aquí y su buscador no expone el radicado: decirlo
  // evita que un vacío de SAMAI se lea como que el proceso no tiene providencias.
  if (r.corporacion === 'corte-suprema') {
    return (
      `${alcance([])}\n\n${cab}\n\nLa Corte Suprema NO permite buscar por radicado: su buscador no expone ese ` +
      'campo (el radicado solo aparece dentro del texto). Búscalo por materia con buscar_jurisprudencia_suprema y ' +
      'localízalo dentro del texto con leer_providencia y buscar.'
    )
  }

  const { items } = await (deps.porRadicado ?? consejo.porRadicado)(r.formateado)
  const uso = alcance([{ clave: 'consejo', detalle: `${items.length} titulada(s)` }])
  const sinFiltros = 'Con radicado se devuelven TODAS las providencias tituladas del proceso: exacto, pagina y limite no aplican.'
  if (!items.length) {
    return (
      `${uso}\n\n${cab}\n\n${sinFiltros}\n\nSAMAI no tiene ninguna providencia TITULADA de este radicado. Tres cosas, juntas: solo ` +
      'titula una PARTE de sus providencias; que no aparezca NO significa que el proceso no exista; y el estado del ' +
      `proceso no está en este MCP: consúltalo en ${consejo.BUSCADOR} o en la Consulta de Procesos de la Rama Judicial.`
    )
  }
  const noFijan =
    r.corporacion === 'desconocida'
      ? 'Los dígitos no fijan una alta corte: lo encontrado está en el buscador del Consejo, que conoce procesos ' +
        'nacidos en tribunales; eso no lo hace asunto suyo.\n\n'
      : ''
  return (
    `${uso}\n\n${cab}\n\n${sinFiltros}\n\n${noFijan}` +
    `${fichas(agrupar(items), new Map())}\n\n` +
    'SAMAI titula una PARTE de sus providencias: que falte un documento aquí no dice que el proceso no lo tenga.' +
    (items.some((p) => p.token)
      ? '\n\nPara leer una: leer_providencia con corte="consejo_estado" y token=<el de la entrada>; en el ' +
        `navegador, ${consejo.enlaceProvidencia('<token>')}. Los tokens caducan en una hora: para citar usa el radicado.`
      : '')
  )
}
