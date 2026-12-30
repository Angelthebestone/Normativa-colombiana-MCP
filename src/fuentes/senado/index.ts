import { recordando } from '../../nucleo/cache/memoria.ts'
import { primerAnio } from '../../nucleo/fecha.ts'
import type { Nodo } from '../../nucleo/html/index.ts'
import { CODIGOS as NORMAS_CON_NOMBRE } from '../../nucleo/norma/codigos.ts'
import { pedir, pedirOk } from '../../nucleo/http/index.ts'
import { type ConsultaNorma, type Hallazgo, refDe, type Busqueda, type FuenteNorma, type Lectura } from '../../nucleo/norma/fuente.ts'
import { esDeLaConsulta, identidadDeTitulo, normalizarNumero } from '../../nucleo/norma/identidad.ts'
import { CanarioError, exigir } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, paraComparar } from '../../nucleo/parse/texto.ts'
import { mensajeDe } from '../../nucleo/registro.ts'

export const BASE_SENADO = 'http://www.secretariasenado.gov.co/senado/basedoc'

const NOMBRE = 'Secretaría del Senado'
const PLAZO_MS = 40_000
const [CODIGOS, ESTATUTOS, CONSTITUCION, LEYES] = ['7835', '18204', '1001', '1183'] as const
const FIJAS = [
  ['ley_0005_1992', 'Ley 5 de 1992 — Reglamento del Congreso (Senado y Cámara)', 'ley', '5', '1992'],
  ['ley_1801_2016', 'Ley 1801 de 2016 — Código Nacional de Seguridad y Convivencia Ciudadana', 'ley', '1801', '2016'],
  ['constitucion_politica_1991', 'Constitución Política de Colombia de 1991', 'constitución', '1', '1991'],
] as const

const AVISO_HTTP = 'Aviso: Secretaría del Senado sirve texto en HTTP sin cifrar.\n\n'

const urlDe = (archivo: string): string => `${BASE_SENADO}/${archivo}.html`

const LINEA_CON_ESPACIOS = /[ \t]+/g

function textoLimpio(pagina: Nodo): string {
  pagina.find('a[title="Ir al inicio"], .caja_vja_encabezado, table.caja_vja_v').reemplazar()
  pagina.find('a.antsig').cada((a) => {
    const p = a.closest('p')
    ;(p.length ? p : a).reemplazar()
  })
  pagina.find('s').cada((s) => s.reemplazar(`~~${s.text()}~~`))
  return pagina
    .textoConSaltos('\n\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((l) => l.replace(LINEA_CON_ESPACIOS, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const actualizacionDe = (html: string): string => {
  const pie = /<[^>]*\bid\s*=\s*["']?update_date\b[\s\S]{0,4000}/i.exec(html)?.[0]
  return pie ? (/Última actualizaci[óo]n:\s*(.*?)\s*(?:Derechos de autor|$)/i.exec(colapsarEspacios(cargar(pie).find('#update_date').text()))?.[1]?.trim() ?? '') : ''
}

function partesPorArticulo(html: string, archivo: string): Map<number, string> {
  const lista = /<select[^>]*>[\s\S]*?<\/select>/i.exec(html)?.[0]
  if (!lista) throw new CanarioError(`el índice del Senado de "${archivo}" ya no trae el <select> de artículos`)
  const opciones = cargar(lista)
    .find('option')
    .mapa((o) => ({ numero: colapsarEspacios(o.text()), parte: /_pr\d+/.exec(o.attr('value') ?? '')?.[0] ?? '' }))
    .filter((o) => /^\d+$/.test(o.numero))
  if (!opciones.length) throw new CanarioError(`el <select> del índice de "${archivo}" no trae ninguna opción de artículo`)
  return new Map(opciones.map((o) => [Number(o.numero), `${archivo}${o.parte}`]))
}

// El artículo que el índice omite se busca en la parte de su vecino anterior o, si no hay, del siguiente.
function parteDe(partes: ReadonlyMap<number, string>, numero: string): string | undefined {
  const n = Number(numero)
  if (!Number.isInteger(n)) return undefined
  const previos = [...partes.keys()].filter((k) => k <= n)
  return partes.get(previos.length ? Math.max(...previos) : Math.min(...partes.keys()))
}

function fragmentoDe(html: string, numero: string): string | undefined {
  const anclas = [...html.matchAll(/<a\b[^>]*\sname\s*=\s*["']?([\w-]+)["']?[^>]*>/gi)]
  const i = anclas.findIndex((a) => a[1] === numero)
  if (i < 0) return undefined
  const inicio = anclas[i]!.index
  const finDocumento = html.indexOf('<!--Fin documento-->', inicio)
  return html.slice(inicio, Math.min(anclas[i + 1]?.index ?? html.length, finDocumento < 0 ? html.length : finDocumento))
}

type Articulo =
  | { readonly ok: true; readonly texto: string; readonly url: string; readonly actualizacion: string }
  | { readonly ok: false; readonly razon: 'no-existe' | 'no-respondio'; readonly detalle: string }

/** Un artículo de un código del Senado; distingue «no existe» de «el portal no respondió». */
export async function articulo(archivo: string, numero: string): Promise<Articulo> {
  const traer = async (url: string, que: string): Promise<{ html: string } | { fallo: string }> => {
    try {
      const { status, cuerpo } = await pedir(url, { plazo: PLAZO_MS })
      return status === 200 ? { html: cuerpo } : { fallo: `${que} respondió ${status} en ${url}` }
    } catch (e) {
      return { fallo: `${url}: ${mensajeDe(e)}` }
    }
  }
  const indice = await traer(urlDe(archivo), 'el índice')
  if ('fallo' in indice) return { ok: false, razon: 'no-respondio', detalle: indice.fallo }
  const partes = partesPorArticulo(indice.html, archivo)
  const parte = parteDe(partes, numero)
  if (!parte) return { ok: false, razon: 'no-existe', detalle: `el índice de "${archivo}" no lista el artículo ${numero}` }
  const ultimo = Math.max(...partes.keys())
  if (Number(numero) > ultimo) return { ok: false, razon: 'no-existe', detalle: `el índice de "${archivo}" llega hasta el artículo ${ultimo}` }
  const pagina = parte === archivo ? indice : await traer(urlDe(parte), 'la parte')
  if ('fallo' in pagina) return { ok: false, razon: 'no-respondio', detalle: pagina.fallo }
  const fragmento = fragmentoDe(pagina.html, numero)
  if (fragmento) return { ok: true, texto: textoLimpio(cargar(fragmento)), url: `${urlDe(parte)}#${numero}`, actualizacion: actualizacionDe(pagina.html) }
  if (!/<a\b[^>]*\sname\s*=\s*["']?\d+["']?[^>]*>/i.test(pagina.html)) throw new CanarioError(`la parte ${parte}.html del Senado ya no trae anclas de artículo`)
  const detalle = `el artículo ${numero} no está en el articulado publicado de "${archivo}" (parte ${parte}.html): el portal lo omite tanto del índice como del texto`
  return { ok: false, razon: 'no-existe', detalle }
}

function hallazgo(archivo: string, titulo: string, descripcion: string): Hallazgo {
  const id = identidadDeTitulo(titulo)
  const m = /\b(ley|decreto|codigo|estatuto|constitucion|acto legislativo)\s*(?:no\.?\s*)?(\d+)\s+de\s+(\d{4})/.exec(paraComparar(titulo))
  const anio = id?.anio || m?.[3] || primerAnio(archivo) || primerAnio(titulo)
  const numero = id?.numero ?? normalizarNumero(m?.[2] ?? '')
  return {
    ref: { fuente: 'senado', archivo },
    titulo,
    resumen: descripcion.replace(/^[-–—\s]+/, '') || 'Secretaría del Senado (HTML sin cifrar)',
    url: urlDe(archivo),
    emisor: NOMBRE,
    identidad: numero && anio ? { tipo: id?.tipo ?? m?.[1] ?? 'ley', numero, anio } : undefined,
  }
}

const hallazgosDeRama = recordando((html): Hallazgo[] =>
  cargar(html)
    .find('a[href*="../"]')
    .mapa((a) => {
      const archivo = /^\.\.\/([a-z0-9_]+)\.html$/i.exec(a.attr('href')?.trim() ?? '')?.[1]
      const titulo = colapsarEspacios(a.text())
      if (!archivo || !titulo) return null
      return hallazgo(archivo, titulo, colapsarEspacios(a.next('.arbol_doc').text() || a.parent().find('.arbol_doc').first().text()))
    }),
)

const listarRama = async (rama: string): Promise<Hallazgo[]> =>
  hallazgosDeRama((await pedirOk('El índice del Senado', `${BASE_SENADO}/arbol/${rama}.html`, { plazo: 25_000 })).cuerpo)

type Anuario = { readonly anio: string; readonly rama: string; readonly desde: number; readonly hasta: number }

// El índice reparte las leyes en una página por año («LEYES 2008 : 1182 A 1269»); antes venían todas en una (medido el 2026-12-29).
const anuariosDe = recordando((html): Anuario[] =>
  cargar(html)
    .find('a.arbol_link')
    .mapa((a) => {
      const [, anio, desde, hasta] = /^LEYES\s+(\d{4})\s*:\s*(\d+)\s+(?:A\s+(\d+)|EN ADELANTE)$/i.exec(colapsarEspacios(a.text())) ?? []
      const rama = /^(\d+)\.html$/.exec(a.attr('href') ?? '')?.[1]
      return anio && desde && rama ? { anio, rama, desde: Number(desde), hasta: hasta ? Number(hasta) : Infinity } : null
    }),
)

type Leyes = { readonly ramas: ReadonlyArray<string>; readonly faltaAnio?: string }

/** Las páginas de leyes que pueden traer lo pedido; sin año ni número, cuáles hay para elegir. */
async function leyesPara({ numero, anio }: ConsultaNorma): Promise<Leyes> {
  const anuarios = anuariosDe((await pedirOk('El índice de leyes del Senado', `${BASE_SENADO}/arbol/${LEYES}.html`, { plazo: 25_000 })).cuerpo)
  if (!anuarios.length) throw new CanarioError('el índice de leyes del Senado ya no trae una página por año')
  if (!anio && !numero) return { ramas: [], faltaAnio: `las leyes se publican en una página por año y no se miraron: repite con anio, de ${anuarios[0]!.anio} a ${anuarios.at(-1)!.anio}` }
  const n = Number(numero)
  return { ramas: anuarios.filter((a) => (anio ? a.anio === anio : a.desde <= n && n <= a.hasta)).map((a) => a.rama) }
}

function ramasPara({ tipo = '' }: ConsultaNorma): ReadonlyArray<string> {
  const t = paraComparar(tipo)
  if (t.includes('constitucion')) return [CONSTITUCION]
  if (t.includes('estatuto')) return [ESTATUTOS, CODIGOS]
  if (t.includes('codigo')) return [CODIGOS]
  return t.includes('ley') ? [LEYES, CODIGOS] : [CODIGOS, ESTATUTOS, CONSTITUCION, LEYES]
}

async function buscar(c: ConsultaNorma, limite: number): Promise<Busqueda> {
  const [ramas, leyes] = [ramasPara(c), ramasPara(c).includes(LEYES) ? await leyesPara(c) : undefined]
  const listadas = (await Promise.all([...ramas.filter((r) => r !== LEYES), ...(leyes?.ramas ?? [])].map(listarRama))).flat()
  if (!listadas.length) throw new CanarioError('el árbol normativo de la Secretaría del Senado ya no devuelve enlaces ../<norma>.html')
  const fijas = FIJAS.map(([archivo, titulo, tipo, numero, anio]) => ({
    ...hallazgo(archivo, titulo, 'Secretaría del Senado (articulado en HTML sin cifrar)'),
    identidad: { tipo, numero, anio },
  }))
  const aguja = paraComparar(c.palabras ?? '')
  const unicos = [...new Map([...fijas, ...listadas].map((h) => [h.url, h])).values()]
  const hallazgos = unicos.filter((h) => esDeLaConsulta(h, c) && paraComparar(`${h.titulo} ${h.resumen} ${h.url}`).includes(aguja)).slice(0, limite)
  exigir(hallazgos.length || !leyes?.faltaAnio, `En la Secretaría del Senado no hay códigos ni estatutos con eso; ${leyes?.faltaAnio}.`)
  return {
    hallazgos,
    nota: leyes?.faltaAnio && `Solo códigos, estatutos y Constitución: ${leyes.faltaAnio}.`,
    cobertura:
      'Consulta la Constitución Política de 1991, el Reglamento del Congreso (Ley 5 de 1992), el Código Nacional de Seguridad y Convivencia (Ley 1801 de 2016), códigos, estatutos generales y leyes en SecretariadelSenado.',
    limitaciones:
      'Sirve únicamente HTML HTTP sin cifrar (sin TLS; no incluye leyes recientes ausentes del índice estático). No afirma vigencia propia; para lectura por artículo usa tipo+numero+anio o el nombre del código.',
  }
}

async function leer(archivo: string): Promise<Lectura> {
  const url = urlDe(archivo)
  const { cuerpo } = await pedirOk('La Secretaría del Senado', url)
  const pagina = cargar(cuerpo)
  pagina.find('select, header, footer, nav').reemplazar()
  const texto = textoLimpio(pagina)
  if (!texto) throw new CanarioError(`la página del Senado (${url}) llegó vacía tras limpiar`)
  const actualizacion = actualizacionDe(cuerpo)
  return {
    titulo: `Norma ${archivo} — ${NOMBRE}`,
    url,
    ficha: actualizacion ? [`Última actualización: ${actualizacion}`] : [],
    texto: `${AVISO_HTTP}${texto}`,
  }
}

// El Código Civil son 84 partes (medido el 2026-12-29): a una petición por segundo, minuto y medio.
const MAXIMO_PARTES = 150

/** Las páginas en que el Senado parte una norma, la primera incluida. */
function partesDe(html: string, archivo: string): ReadonlyArray<string> {
  if (!html.includes(`${archivo}_pr`)) return [archivo]
  // Todas las opciones del índice: las últimas partes de la Constitución solo listan «TRANSITORIO n» (medido el 2026-12-29).
  const listadas = (/<select[^>]*>[\s\S]*?<\/select>/i.exec(html)?.[0] ?? '').matchAll(/_pr\d+/g)
  const partes = [...new Set([archivo, ...[...listadas].map(([parte]) => `${archivo}${parte}`)])].sort()
  if (partes.length > MAXIMO_PARTES) throw new CanarioError(`el índice del Senado de "${archivo}" declara ${partes.length} partes, más de las ${MAXIMO_PARTES} que se descargan`)
  return partes
}

// Cada parte trae su cabecera y el aviso de derechos: al unirlas va solo el documento, y el aviso una vez.
const DOCUMENTO = /<!--Inicio documento-->([\s\S]*?)<!--Fin documento-->([\s\S]*)/

function soloDocumento(cuerpo: string, url: string): string {
  const fragmento = DOCUMENTO.exec(cuerpo)?.[1]
  const texto = fragmento === undefined ? '' : textoLimpio(cargar(fragmento))
  if (!texto) throw new CanarioError(`la página del Senado (${url}) ya no marca dónde empieza y acaba el documento`)
  return texto
}

/** La norma entera, parte por parte; `leer` solo trae la primera. */
export async function leerCompleta(archivo: string): Promise<Lectura> {
  const primera = await leer(archivo)
  const { cuerpo } = await pedirOk('La Secretaría del Senado', primera.url)
  const trozos = [soloDocumento(cuerpo, primera.url)]
  for (const parte of partesDe(cuerpo, archivo).slice(1)) {
    trozos.push(soloDocumento((await pedirOk('La Secretaría del Senado', urlDe(parte))).cuerpo, urlDe(parte)))
  }
  const pie = textoLimpio(cargar(DOCUMENTO.exec(cuerpo)?.[2] ?? ''))
  const nombre = NORMAS_CON_NOMBRE.find((c) => c.senado === archivo)?.nombre
  return { ...primera, titulo: nombre ? `${nombre} — ${NOMBRE}` : primera.titulo, texto: [AVISO_HTTP.trim(), ...trozos, pie].join('\n\n') }
}

export const SENADO: FuenteNorma = { clave: 'senado', nombre: NOMBRE, buscar, leer: (ref) => leerCompleta(refDe(ref, 'senado').archivo) }
