import * as consejo from '../../fuentes/jurisprudencia/consejoestado/index.ts'
import { componentes, radicadoOMuere } from '../../nucleo/citas/index.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'
import { alcance } from '../../nucleo/respuesta/alcance.ts'
import { vacio } from '../../nucleo/respuesta/vacio.ts'
import { limiteDe, noAplica, paginaDe, palabrasDe, paramsLectura, puestos, sobrantes } from './comun.ts'
import type { Crudo } from './esquema.ts'
import type { ListaConsejo, Pedido, Respuesta } from './pedido.ts'

// SAMAI pagina por problema jurídico y no por caso; esta memoria evita contar dos veces el mismo radicado entre
// páginas de la MISMA búsqueda. Es estado de sesión deliberado, acotado a una clave y sin datos de personas.
const memoriaCE: { clave: string; paginas: Map<string, number> } = { clave: '', paginas: new Map() }

const SIN_DESTINO =
  'Indica qué buscar con palabras o tema, un radicado de 23 dígitos o el id de una providencia, por ejemplo ' +
  '{corte:"consejo_estado", palabras:"nulidad electoral"} o {corte:"consejo_estado", ' +
  'radicado:"11001-03-28-000-2022-00132-00"}.'

function lecturaDe(r: Crudo, id: string): Pedido {
  consejo.idDeTexto(id)
  const avisos = puestos(r, ['radicado']).map(
    () => 'Se usó id y se ignoró radicado: el id ya identifica la providencia dentro del proceso.',
  )
  const sueltos = sobrantes(r, ['corte', 'id', 'radicado', 'seccion', 'buscar', 'desde', 'limite_caracteres'])
  if (sueltos.length) {
    noAplica(
      sueltos,
      'una lectura',
      'consejo_estado',
      'Con el Consejo se lee con el id de una lista (o el radicado, que devuelve las providencias del proceso); ' +
        'para buscar por texto, usa palabras sin id.',
    )
  }
  return {
    clase: 'lectura',
    via: { corte: 'consejo_estado', id },
    params: paramsLectura(r, avisos),
  }
}

function porRadicado(r: Crudo, pedido: string): Pedido {
  const sueltos = sobrantes(r, ['corte', 'radicado'])
  if (sueltos.length) {
    noAplica(
      sueltos,
      'una lista por radicado',
      'consejo_estado',
      'Con radicado se devuelven TODAS las providencias tituladas del proceso: no lleva palabras, exacto, ' +
        'pagina ni limite. Quita esos campos.',
    )
  }
  if (r.palabras !== undefined || r.tema !== undefined) {
    throw new ArgumentoInvalidoError(
      'Usa palabras o radicado, no los dos: el radicado ya identifica el proceso y su texto no se busca así.',
    )
  }
  return { clase: 'lista', corte: 'consejo_estado', radicado: pedido, exacto: true, pagina: 1, limite: 10, avisos: [] }
}

function listaDe(r: Crudo): ListaConsejo {
  if (r.desde !== undefined || r.hasta !== undefined) {
    throw new ArgumentoInvalidoError(
      'El buscador del Consejo de Estado no expone filtro por fecha: quita desde/hasta y acota con palabras; ' +
        'para un proceso usa su radicado.',
    )
  }
  const sueltos = sobrantes(r, ['corte', 'palabras', 'tema', 'exacto', 'pagina', 'limite'])
  if (sueltos.length) {
    noAplica(
      sueltos,
      'una lista',
      'consejo_estado',
      'Busca con palabras o tema, y recorre con pagina y limite; para leer una providencia usa su id o el radicado ' +
        'del proceso.',
    )
  }
  if (r.palabras !== undefined && r.tema !== undefined) {
    throw new ArgumentoInvalidoError(
      '«palabras» y «tema» listan de dos formas; el Consejo no tiene tesauro, así que usa una sola: ' +
        'palabras="nulidad electoral".',
    )
  }
  const crudo = r.palabras ?? r.tema
  if (crudo === undefined) throw new ArgumentoInvalidoError(SIN_DESTINO)
  const { texto, exacto } = palabrasDe(crudo, r.exacto, true)
  if (!texto) throw new ArgumentoInvalidoError('«palabras» necesita un término; sin él SAMAI devolvería su corpus.')
  return {
    corte: 'consejo_estado',
    texto,
    exacto,
    pagina: paginaDe(r.pagina),
    limite: limiteDe({
      valor: r.limite,
      defecto: 5,
      maximo: 10,
      corte: 'consejo_estado',
      aviso: 'SAMAI pagina en bloques de ~10: para ver más, avanza con pagina.',
    }),
    avisos: r.tema === undefined ? [] : [`El Consejo de Estado no clasifica por tema: se buscó «${texto}» como palabras.`],
  }
}

export function pedidoConsejo(r: Crudo): Pedido {
  if (r.id !== undefined) return lecturaDe(r, r.id)
  if (r.radicado === undefined) return { clase: 'lista', ...listaDe(r) }
  return porRadicado(r, r.radicado)
}

async function porTexto(p: ListaConsejo & { texto: string }): Promise<Respuesta> {
  const { texto, pagina, limite, exacto } = p
  const r = await consejo.buscar(texto, limite, pagina, exacto)

  const repetidos = repetidasDe(texto, r.items, r.pagina)

  if (!r.items.length) {
    return {
      clase: 'lista',
      texto: vacio(
        `providencias del Consejo de Estado sobre "${texto}" en la página ${r.pagina}`,
        r.paginas > 0
          ? `La búsqueda tiene ${r.paginas} página(s): pide una entre 1 y ${r.paginas}.`
          : 'Prueba con un término más general.',
      ),
    }
  }
  const grupos = agrupar(r.items)
  const documentos = r.items.length
  const radicados = grupos.size
  const conId = r.items.some((x) => x.id)

  return {
    clase: 'lista',
    texto:
      `${alcance([{ clave: 'consejo', detalle: `${documentos} providencia(s)` }])}\n\n` +
      `Página ${r.pagina} de ${r.paginas}${exacto && !r.ampliada ? ' (con la frase exacta)' : ''} en el Consejo de Estado; ` +
      (documentos === radicados
        ? `se muestran ${documentos} providencia(s).\n`
        : `se muestran ${documentos} documento(s) de ${radicados} radicado(s).\n`) +
      `${r.nota ? `${r.nota}\n` : ''}\n` +
      fichas(grupos, repetidos) +
      (r.pagina < r.paginas ? `\n\nHay más: repite con pagina=${r.pagina + 1}.` : '') +
      (repetidos.size
        ? `\n\nUNA PROVIDENCIA PUEDE REPETIRSE ENTRE PÁGINAS: ${repetidos.size} de estos ${radicados} radicado(s) ` +
          `ya se devolvieron en páginas anteriores de esta misma búsqueda y van marcados arriba. SAMAI pagina por ` +
          `problema jurídico y no por caso, así que ${radicados - repetidos.size} son nuevos.`
        : '') +
      (conId ? `\n\n${PARA_LEER}` : '') +
      '\n\nLa fecha que se muestra es la del PROCESO, no la de la providencia: esa se lee en su texto. ' +
      `Para citar usa el radicado, que es lo que se pega en ${consejo.BUSCADOR}.`,
  }
}

const PARA_LEER = 'Para leer una: jurisprudencia con corte="consejo_estado" e id=<el de la entrada>. El id no caduca.'

function agrupar(items: ReadonlyArray<consejo.Providencia>): Map<string, consejo.Providencia[]> {
  const porRadicado = new Map<string, consejo.Providencia[]>()
  for (const p of items) {
    const docs = porRadicado.get(p.radicado)
    if (docs) docs.push(p)
    else porRadicado.set(p.radicado, [p])
  }
  return porRadicado
}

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
        d.id ? `  id: ${d.id}` : '',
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

// SAMAI pagina por titulación, no por caso: un radicado se repite en varias páginas.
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

async function porRadicadoDe(pedido: string): Promise<Respuesta> {
  const r = radicadoOMuere(pedido)
  const cab = [`Radicado ${r.formateado}`, componentes(r)].join('\n')

  if (r.corporacion === 'corte-suprema') {
    return {
      clase: 'lista',
      texto:
        `${alcance([])}\n\n${cab}\n\nLa Corte Suprema NO permite buscar por radicado: su buscador no expone ese ` +
        'campo (el radicado solo aparece dentro del texto). Búscalo por materia con jurisprudencia con ' +
        'corte="suprema" y localízalo dentro del texto con buscar.',
    }
  }

  const { items } = await consejo.porRadicado(r.formateado)
  const uso = alcance([{ clave: 'consejo', detalle: `${items.length} titulada(s)` }])
  const sinFiltros = 'Con radicado se devuelven TODAS las providencias tituladas del proceso: exacto, pagina y limite no aplican.'
  if (!items.length) {
    return {
      clase: 'lista',
      texto:
        `${uso}\n\n${cab}\n\n${sinFiltros}\n\nSAMAI no tiene ninguna providencia TITULADA de este radicado. Tres cosas, juntas: solo ` +
        'titula una PARTE de sus providencias; que no aparezca NO significa que el proceso no exista; y el estado del ' +
        `proceso no está en este MCP: consúltalo en ${consejo.BUSCADOR} o en la Consulta de Procesos de la Rama Judicial.`,
    }
  }
  const noFijan =
    r.corporacion === 'desconocida'
      ? 'Los dígitos no fijan una alta corte: lo encontrado está en el buscador del Consejo, que conoce procesos ' +
        'nacidos en tribunales; eso no lo hace asunto suyo.\n\n'
      : ''
  return {
    clase: 'lista',
    texto:
      `${uso}\n\n${cab}\n\n${sinFiltros}\n\n${noFijan}` +
      `${fichas(agrupar(items), new Map())}\n\n` +
      'SAMAI titula una PARTE de sus providencias: que falte un documento aquí no dice que el proceso no lo tenga.' +
      (items.some((x) => x.id) ? `\n\n${PARA_LEER}` : ''),
  }
}

export async function escribirListaConsejo(p: ListaConsejo): Promise<Respuesta> {
  if (p.radicado !== undefined) return porRadicadoDe(p.radicado)
  if (p.texto === undefined) {
    throw new ArgumentoInvalidoError('Una lista del Consejo necesita palabras, tema o un radicado; el id se usa para leer.')
  }
  const aviso = p.avisos.length ? `${p.avisos.join('\n')}\n\n` : ''
  const r = await porTexto({ ...p, texto: p.texto })
  return { clase: 'lista', texto: aviso + r.texto }
}
