import { BASE_GESTOR, parseResultados, type Resultado } from '../../nucleo/parse/gestor.ts'
import { sinTildes, tieneTildes } from '../../nucleo/parse/texto.ts'
import { obtener, poner, TTL_BUSQUEDA_MS } from '../../nucleo/cache/index.ts'
import { quitarStopwords, terminosSignificativos } from '../../nucleo/parse/stopwords.ts'
import { idTipo } from '../../nucleo/citas/index.ts'
import { entero, traer } from './portal.ts'
import { resolver } from './catalogos.ts'
import { entidadesDe } from './entidades.ts'

export type Filtros = {
  palabras?: string | undefined
  tipo?: string | number | undefined
  numero?: string | number | undefined
  anio?: string | number | undefined
  institucion?: string | undefined
}

type Encontrado = {
  total: number
  items: Resultado[]
  nota?: string | undefined
  /** La institución con la que se filtró en el portal; sin ella, los resultados no están atribuidos. */
  institucion?: string | undefined
}

// La caché devuelve `unknown`: lo recuperado se estrecha aquí en vez de afirmarlo con `as`.
type Guardado = { total: number; items: Resultado[] }

const esResultado = (v: unknown): v is Resultado =>
  typeof v === 'object' &&
  v !== null &&
  ['id', 'titulo', 'resumen', 'url'].every((campo) => typeof Reflect.get(v, campo) === 'string')

const esGuardado = (v: unknown): v is Guardado => {
  if (typeof v !== 'object' || v === null) return false
  const total = Reflect.get(v, 'total')
  const items = Reflect.get(v, 'items')
  return typeof total === 'number' && Array.isArray(items) && items.every(esResultado)
}

// Solo cachea resultados no vacíos (un vacío puede ser fallo pasajero) y copia el arreglo porque se muta.
async function consultar(
  p: URLSearchParams,
  termino = '',
): Promise<{ total: number; items: Resultado[] }> {
  p.set('t', 'ejecuta_busqueda_avanzada2')
  const clave = `gestor:buscar:${p}|${termino}`
  const guardado = obtener(clave)
  if (esGuardado(guardado)) return { total: guardado.total, items: [...guardado.items] }
  const r = parseResultados(await traer(`${BASE_GESTOR}/gestion/funphp/funajax.php?${p}`), termino)
  if (r.items.length) poner(clave, { total: r.total, items: [...r.items] }, TTL_BUSQUEDA_MS)
  return r
}

// El buscador une con OR y no descarta vacías; quitarlas evita resultados de relleno.
const avisoPalabrasVacias = (descartadas: ReadonlyArray<string>): string =>
  `Se ignoraron palabras vacías (${descartadas.join(', ')}): el buscador del portal las une con OR e inundan el resultado.`

async function parametros(f: Filtros): Promise<{ p: URLSearchParams; notas: string[] }> {
  const p = new URLSearchParams()
  const notas: string[] = []
  if (f.palabras) {
    const { usadas, descartadas } = quitarStopwords(f.palabras)
    p.set('palabras', usadas)
    if (descartadas.length) notas.push(avisoPalabrasVacias(descartadas))
  }
  if (f.tipo !== undefined && f.tipo !== '') {
    const id = await resolver(f.tipo, 'tipos')
    if (id) p.set('tipdoc', id)
    else notas.push(`El Gestor no tiene el tipo "${f.tipo}"; se buscó sin filtrar por tipo.`)
  }
  const num = entero(f.numero)
  const anio = entero(f.anio)
  if (num) p.set('nrodoc', num)
  if (anio) p.set('ano', anio)
  return { p, notas }
}

// Medido el 2026-12-04: `entidad1` junto a `palabras` devuelve 0 documentos; la entidad se lista sin palabras y se filtra aquí.
type ConHeno = { readonly item: Resultado; readonly heno: string }
const conHeno = (items: ReadonlyArray<Resultado>): ConHeno[] =>
  items.map((item) => ({ item, heno: sinTildes(`${item.titulo} ${item.resumen}`).toLowerCase() }))

function porPalabras(items: ReadonlyArray<ConHeno>, terminos: ReadonlyArray<string>): Resultado[] {
  return items.filter(({ heno }) => terminos.every((t) => heno.includes(t))).map(({ item }) => item)
}

/**
 * El portal une las palabras con OR y ordena a su manera: medido el 2026-12-15, «protección defensores derechos
 * humanos» encabezaba con la Ley 2244 de 2022. Se ordena primero lo que contiene más palabras significativas en
 * título y resumen (estable: a igual cuenta manda el orden del portal) y se dice. O(n·m).
 */
function porCoincidencias(
  items: ReadonlyArray<ConHeno>,
  terminos: ReadonlyArray<string>,
): { items: ConHeno[]; nota?: string } {
  if (terminos.length < 2) return { items: [...items] }
  const contadas = items.map((par, pos) => ({ par, pos, n: terminos.filter((t) => par.heno.includes(t)).length }))
  const ordenadas = [...contadas].sort((a, b) => b.n - a.n || a.pos - b.pos)
  const completas = contadas.filter((c) => c.n === terminos.length).length
  if (completas === items.length) return { items: ordenadas.map((c) => c.par) }
  return {
    items: ordenadas.map((c) => c.par),
    nota:
      `El portal amplió con OR: ${completas} de ${items.length} resultado(s) contienen las ${terminos.length} palabras ` +
      'en título o resumen; van primero los que cubren más.',
  }
}

async function buscarPorEntidad(f: Filtros, entidades: ReadonlyArray<string>): Promise<Encontrado> {
  const { p, notas } = await parametros({ ...f, palabras: undefined })
  const items: Resultado[] = []
  const vistos = new Set<string>()
  for (const entidad of entidades) {
    const q = new URLSearchParams(p)
    q.set('entidad1', entidad)
    for (const i of (await consultar(q)).items) {
      if (vistos.has(i.id)) continue
      vistos.add(i.id)
      items.push(i)
    }
  }
  const terminos = f.palabras ? terminosSignificativos(f.palabras) : []
  const filtrados = terminos.length ? porPalabras(conHeno(items), terminos) : items
  if (terminos.length) {
    notas.push(
      'El Gestor no combina entidad y palabras (medido el 2026-12-04: devuelve 0); se listó la entidad y se ' +
        'filtraron las palabras en título y resumen.',
    )
  } else if (f.palabras) {
    // Todas las palabras eran vacías: el mismo aviso que da la ruta sin entidad.
    const { descartadas } = quitarStopwords(f.palabras)
    if (descartadas.length) notas.push(avisoPalabrasVacias(descartadas))
  }
  return { total: filtrados.length, items: filtrados, institucion: f.institucion, nota: notas.join(' ') || undefined }
}

export async function buscar(f: Filtros): Promise<Encontrado> {
  if (f.institucion && !f.numero) {
    const entidades = await entidadesDe(f.institucion)
    if (!entidades.length) {
      return {
        total: 0,
        items: [],
        nota:
          `El catálogo del Gestor no tiene una entidad para "${f.institucion}": se omitió este paso en vez de ` +
          'buscar sin filtro y devolver normas de otra entidad.',
      }
    }
    return buscarPorEntidad(f, entidades)
  }
  return buscarSinEntidad(f)
}

// El catálogo de tipos del Gestor identifica «Acto Legislativo» con tipdoc=2 (medido el 2026-12-16 en
// consulta_avanzada.php); es el mismo id de la tabla de citas. Solo este tipo guarda sus números con cero delante.
const TIPDOC_ACTO_LEGISLATIVO = String(idTipo('acto legislativo') ?? '')

// El tipo ya resuelto por `parametros`/`resolver` queda en `tipdoc`: comparar ese id, y no el texto crudo de quien llama,
// cubre por igual id, nombre, mayúsculas y tildes. Sin `tipdoc` resuelto (tipo desconocido o sin tipo) no se afirma acto.
const esActoLegislativo = (p: URLSearchParams): boolean => p.get('tipdoc') === TIPDOC_ACTO_LEGISLATIVO

async function buscarSinEntidad(f: Filtros): Promise<Encontrado> {
  const { p, notas } = await parametros(f)
  if (![...p.keys()].length) throw new Error('Indica al menos un filtro o unas palabras para buscar.')

  let { total, items } = await consultar(p, f.palabras ?? '')

  // `nrodoc` compara texto exacto y solo los actos legislativos se guardan con número de dos dígitos: `nrodoc=1` devuelve
  // 0 y `nrodoc=01` el Acto Legislativo 01 de 2016 (medido el 2026-12-16, id Gestor 75874; el 02/2023 es el 213791).
  // Leyes, decretos y resoluciones se guardan sin cero: el reintento con cero delante es solo para actos legislativos.
  const nro = p.get('nrodoc')
  let efectivos = p
  if (!items.length && esActoLegislativo(p) && nro && nro.length === 1) {
    const conCero = new URLSearchParams(p)
    conCero.set('nrodoc', `0${nro}`)
    ;({ total, items } = await consultar(conCero, f.palabras ?? ''))
    // Las variantes siguientes parten de los parámetros efectivos: con reintento, los del número con cero, no los
    // originales con `nrodoc=N` que el portal ya devolvió vacíos.
    efectivos = conCero
  }

  // El portal no normaliza tildes (`gestión` ≠ `gestion`): se consulta la variante sin tildes sobre los mismos parámetros
  // efectivos y se unen los resultados sin repetir la búsqueda que ya salió vacía.
  const palabrasConTilde = efectivos.get('palabras') ?? ''
  if (f.palabras && tieneTildes(palabrasConTilde)) {
    const sinTilde = new URLSearchParams(efectivos)
    sinTilde.set('palabras', sinTildes(palabrasConTilde))
    try {
      const otra = await consultar(sinTilde, f.palabras ?? '')
      const vistos = new Set(items.map((i) => i.id))
      const extra = otra.items.filter((i) => !vistos.has(i.id))
      if (extra.length) {
        items = [...items, ...extra]
        total += extra.length
        notas.push('Se unieron los resultados con y sin tildes: el portal los trata como búsquedas distintas.')
      }
    } catch (e) {
      // El fallo de la variante sin tildes no tumba la búsqueda, pero tampoco se traga: se anota a stderr.
      process.stderr.write(
        `${JSON.stringify({
          ts: new Date().toISOString(),
          evento: 'gestor_busqueda_sin_tildes',
          error: e instanceof Error ? e.message : String(e),
        })}\n`,
      )
    }
  }

  if (f.palabras && items.length) {
    const orden = porCoincidencias(conHeno(items), terminosSignificativos(f.palabras))
    items = orden.items.map(({ item }) => item)
    if (orden.nota) notas.push(orden.nota)
    const heno = orden.items.map(({ heno }) => heno).join(' ')
    const ausentes = (p.get('palabras') ?? '')
      .split(' ')
      .filter((t) => t && !heno.includes(sinTildes(t).toLowerCase()))
    if (ausentes.length) {
      notas.push(
        `Atención: ${ausentes.map((t) => `"${t}"`).join(' y ')} no aparece en ningún resultado — ` +
          `el portal une los términos con OR, así que coincidió solo el resto.`,
      )
    }
  }

  return { total, items, nota: notas.join(' ') || undefined }
}
