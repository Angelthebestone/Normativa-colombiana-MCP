import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { filtrarPorTipo, normalizarNumero, normalizarTipo } from '../../../nucleo/norma/identidad.ts'
import { mensajeAnioInvalido } from '../../../nucleo/fecha.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { regulador, type OpcionesSectorial, type ResultadoSectorial } from '../adaptador.ts'
import { enPaginaServida, fusionar, porAnio, porAnioDesc, porTexto, recorteDe, todosLosCampos } from '../listado.ts'
import { BASE, leerPagina, urlDe } from './mincit-filas.ts'

const RUTA = '/normatividad'
const CONJUNTAS = 'circulares-conjuntas'
const SLUG = /^(\d{4})(?:-(\d{4}))?$/
const TIPOS = ['Ley', 'Decreto', 'Resolución', 'Circular'] as const
const SECCIONES = ['decretos', 'leyes', 'resoluciones', 'circulares'] as const

type Seccion = (typeof SECCIONES)[number]

type Indice = { readonly seccion: Seccion; readonly slugs: ReadonlyArray<string> }

type Rango = { readonly desde: number; readonly hasta: number }


type Pagina = { readonly seccion: Seccion; readonly slug: string; readonly url: string }

type Eleccion = {
  readonly seccion: Seccion
  readonly slugAnio: string | undefined
  readonly conjuntas: boolean
  readonly disponibles: ReadonlyArray<string>
}


function rangoDeSlug(slug: string): Rango | undefined {
  const m = SLUG.exec(slug)
  if (!m) return undefined
  const a = Number(m[1])
  const b = m[2] === undefined ? a : Number(m[2])
  return { desde: Math.min(a, b), hasta: Math.max(a, b) }
}

function leerIndice(cuerpo: string, seccion: Seccion, url: string): Indice {
  const $ = cargar(cuerpo)
  const prefijo = `${RUTA}/${seccion}/`
  const slugs: string[] = []
  $('a[href]').each((_, a) => {
    const u = urlDe($(a).attr('href') ?? '')
    if (!u || !u.pathname.startsWith(prefijo)) return
    const slug = u.pathname.slice(prefijo.length).replace(/\/+$/, '')
    if (!slug || slug.includes('/')) return
    if (slug === CONJUNTAS ? seccion !== 'circulares' : rangoDeSlug(slug) === undefined) return
    if (!slugs.includes(slug)) slugs.push(slug)
  })
  if (!slugs.some((s) => /^\d{4}$/.test(s))) {
    throw new CanarioError(`el índice de ${seccion} de MinCIT (${url}) no enlaza ningún año`)
  }
  return { seccion, slugs }
}

function seccionesDe(tipo: string | undefined): ReadonlyArray<Seccion> {
  if (!tipo) return SECCIONES
  const t = normalizarTipo(tipo)
  if (t.startsWith('decreto')) return ['decretos']
  if (t.startsWith('ley')) return ['leyes']
  if (t.startsWith('resolucion')) return ['resoluciones']
  if (t.startsWith('circular')) return ['circulares']
  throw new ArgumentoInvalidoError(`MinCIT no publica el tipo "${tipo}" en esta fuente. Usa uno de: ${TIPOS.join(', ')}.`)
}

function anioDe(opts: OpcionesSectorial): string {
  const anio = opts.anio?.trim() ?? ''
  if (anio && !/^\d{4}$/.test(anio)) throw new ArgumentoInvalidoError(mensajeAnioInvalido(anio))
  return anio
}

function elegir(indice: Indice, anio: string): Eleccion {
  const anios = indice.slugs.filter((s) => rangoDeSlug(s) !== undefined)
  const slugAnio = anio
    ? anios.find((s) => {
        const r = rangoDeSlug(s)
        return r !== undefined && Number(anio) >= r.desde && Number(anio) <= r.hasta
      })
    : anios.find((s) => /^\d{4}$/.test(s))
  return {
    seccion: indice.seccion,
    slugAnio,
    conjuntas: indice.seccion === 'circulares' && indice.slugs.includes(CONJUNTAS),
    disponibles: anios,
  }
}

function paginasDe(e: Eleccion): Pagina[] {
  const base = `${BASE}${RUTA}/${e.seccion}`
  const paginas: Pagina[] = []
  if (e.slugAnio) paginas.push({ seccion: e.seccion, slug: e.slugAnio, url: `${base}/${e.slugAnio}` })
  if (e.conjuntas) paginas.push({ seccion: e.seccion, slug: CONJUNTAS, url: `${base}/${CONJUNTAS}` })
  return paginas
}

function mensajeSinAnio(anio: string, elecciones: ReadonlyArray<Eleccion>): string {
  const detalle = elecciones.map((e) => `${e.seccion}: ${e.disponibles.join(', ')}`).join('; ')
  return `MinCIT no publica el año ${anio}. Años y rangos disponibles: ${detalle}.`
}

function notasDeSeleccion(anio: string, elecciones: ReadonlyArray<Eleccion>): string[] {
  if (!anio) {
    const e = elecciones[0]
    const detalle = elecciones.map((x) => `${x.seccion} ${x.slugAnio ?? ''}${x.conjuntas ? ' y conjuntas' : ''}`).join(', ')
    return [
      elecciones.length === 1
        ? `Sin anio solo se consultó ${e?.slugAnio ?? ''}${e?.conjuntas ? ' y las circulares conjuntas' : ''}; indica anio para otros años.`
        : `Sin anio solo se consultó lo más reciente de cada sección (${detalle}); indica anio para otros años.`,
    ]
  }
  const saltadas = elecciones.filter((e) => e.slugAnio === undefined)
  if (!saltadas.length) return []
  const sin = saltadas.filter((e) => !e.conjuntas).map((e) => e.seccion)
  const con = saltadas.filter((e) => e.conjuntas).map((e) => e.seccion)
  return [
    sin.length ? `El índice de ${sin.join(', ')} no enlaza ${anio}; se consultaron las demás secciones.` : '',
    con.length ? `El índice de ${con.join(', ')} no enlaza ${anio}; se consultaron las circulares conjuntas.` : '',
  ].filter(Boolean)
}

// El portal escribe 0732 y el número se guarda normalizado: la búsqueda numérica se normaliza igual.
function agujaDe(texto: string | undefined): string | undefined {
  const t = texto?.trim() ?? ''
  if (!t) return undefined
  return /^\d+(?:-\d+)*$/.test(t) ? normalizarNumero(t) : t
}

async function pedirPagina(url: string): Promise<string> {
  const r = await pedir(url, 60_000)
  if (r.status !== 200) throw new Error(`El portal de MinCIT respondió ${r.status} al pedir ${url}.`)
  return r.cuerpo
}

async function buscar(opts: OpcionesSectorial): Promise<ResultadoSectorial> {
  const anio = anioDe(opts)
  const secciones = seccionesDe(opts.tipo)
  const indices = await Promise.all(
    secciones.map(async (seccion) => {
      const url = `${BASE}${RUTA}/${seccion}`
      return leerIndice(await pedirPagina(url), seccion, url)
    }),
  )
  const elecciones = indices.map((i) => elegir(i, anio))
  const paginas = elecciones.flatMap(paginasDe)
  if (anio && paginas.length === 0) throw new ArgumentoInvalidoError(mensajeSinAnio(anio, elecciones))

  const leidas = await Promise.all(paginas.map(async (p) => ({ p, ...leerPagina(await pedirPagina(p.url), p.url) })))
  const items = leidas.flatMap((l) => l.items)
  const omitidas = leidas.reduce((n, l) => n + l.omitidas, 0)
  const vacias = leidas.filter((l) => l.vacia).map((l) => `${l.p.seccion}/${l.p.slug}`)

  // Sin número la clave de fusionar sería solo tipo y año: dos circulares conjuntas de fechas distintas se tomarían por una (medido el 2026-12-06).
  const { items: numerados, fusionadas } = fusionar(items.filter((a) => a.numero))
  const unicos = [...numerados, ...items.filter((a) => !a.numero)]
  const xs = filtrarPorTipo(porAnio(porTexto(unicos, agujaDe(opts.texto), todosLosCampos), anio), opts.tipo)
  const ordenados = opts.texto ? xs : porAnioDesc(xs)
  const { limite } = recorteDe(opts)

  const soloConjuntas = anio !== '' && elecciones.every((e) => e.slugAnio === undefined) && elecciones.some((e) => e.conjuntas)
  if (soloConjuntas && ordenados.length === 0) throw new ArgumentoInvalidoError(mensajeSinAnio(anio, elecciones))

  const notas = [
    ...notasDeSeleccion(anio, elecciones),
    omitidas === 1
      ? 'Se omitió 1 fila del portal sin año o sin enlace de descarga.'
      : omitidas > 1
        ? `Se omitieron ${omitidas} filas del portal sin año o sin enlace de descarga.`
        : '',
    vacias.length ? `El portal no publica filas en ${vacias.join(', ')}.` : '',
    fusionadas > 0 ? `${fusionadas} duplicado(s) fusionado(s).` : '',
    ordenados.length > limite ? `Coinciden ${ordenados.length}; se muestran ${limite}. Sube limite para ver más.` : '',
  ].filter(Boolean)

  return {
    items: enPaginaServida(ordenados, limite),
    total: ordenados.length,
    url: paginas.map((p) => p.url).join(' , '),
    ...(notas.length ? { nota: notas.join(' ') } : {}),
  }
}

export default regulador({
  id: 'mincit',
  nombre: 'Ministerio de Comercio, Industria y Turismo',
  sector: 'comercio, industria, turismo y comercio exterior',
  portal: `${BASE}${RUTA}`,
  tiposDocumento: [...TIPOS],
  advertencia:
    'Cubre solo lo que el MinCIT publica en su sección de normatividad: leyes, decretos, resoluciones y ' +
    'circulares, agrupados por año en el índice del portal. No cubre conceptos, doctrina, proyectos de ' +
    'normatividad ni jurisprudencia, ni el Decreto Único Reglamentario del sector (DUR): el DUR se lee con ' +
    'norma, tipo decreto, número 1074, año 2015, sin institución. El listado es lo que el portal publica y no ' +
    'prueba vigencia ni que una norma no exista. El texto se lee del PDF enlazado: cada enlace redirige a ' +
    '/mincit_files, ruta que el robots.txt del portal desaconseja a los rastreadores (medido el 2026-12-06); se ' +
    'pide un solo documento por lectura, a petición y sin recorrer el portal. Si el PDF es un escaneo, se dice ' +
    'y no se inventa su contenido.',
  buscar,
})
