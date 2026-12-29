import type { Nodo } from '../../nucleo/html/index.ts'
import { cuerpoOk, formulario, type Origen, pedir, pedirOk } from '../../nucleo/http/index.ts'
import { ArgumentoInvalidoError, CanarioError, exigir } from '../../nucleo/parse/errores.ts'
import { cargar, textoDe } from '../../nucleo/parse/limpieza.ts'
import { type Documento, esElNumero, type FiltroDeProyectos, type Hallados, numerosDe, type ProyectoDeLey } from './tipos.ts'

const BASE = 'https://leyes.senado.gov.co'
export const ORIGEN_SENADO: Origen = { nombre: 'el Senado', dominios: [BASE] }
// La búsqueda de ley y la de acto legislativo redactan distinto el vacío (medido el 2026-12-29).
const SIN_RESULTADOS = /^No se encontraron resultados(?: con los criterios especificados)?\.?$/
const SIN_PROYECTO = 'No se encontró un proyecto con el ID'
// Sin ningún filtro el portal corta en 100 filas (medido el 2026-12-29).
const TOPE_SIN_FILTRO = 100

type Coleccion = 'pdly' | 'pal'

type Fila = {
  readonly id?: number
  readonly numero_senado?: string | null
  readonly numero_camara?: string | null
  readonly cuatrenio?: string | null
  readonly titulo?: string | null
  readonly autor?: string | null
  readonly comision?: string | null
  readonly estado?: string | null
}

const COLECCIONES = { ley: ['pdly'], acto_legislativo: ['pal'] } as const

const enlaceDe = (coleccion: Coleccion, id: string): string => `${BASE}/api/get_detalle_${coleccion}.php?id=${id}`

/** Envía el formulario de búsqueda; el portal usa `success:false` tanto para «no hay» como para «falló». */
async function consultar(coleccion: Coleccion, campos: Readonly<Record<string, string>>): Promise<ReadonlyArray<Fila>> {
  // Una «/» en cualquier campo activa el cortafuegos del portal (medido el 2026-12-29).
  exigir(!Object.values(campos).some((v) => v.includes('/')), 'El buscador del Senado no admite «/»: su cortafuegos bloquea la consulta.')
  const r = await pedir(`${BASE}/api/search_${coleccion}.php`, { plazo: 40_000, accept: 'application/json', ...formulario(campos) })
  return filasDe(cuerpoOk(r, 'El Senado', 'buscar proyectos'))
}

function filasDe(cuerpo: string): ReadonlyArray<Fila> {
  if (/Web Page Blocked/i.test(cuerpo)) throw new Error('El cortafuegos del Senado bloqueó la consulta: no es un vacío.')
  const json = jsonDe(cuerpo)
  if (json.success === true && Array.isArray(json.data)) return json.data
  if (json.success === false && typeof json.message === 'string') {
    if (SIN_RESULTADOS.test(json.message)) return []
    throw new Error(`El Senado respondió con error: «${json.message}».`)
  }
  throw new CanarioError('la búsqueda del Senado ya no trae success, data y message')
}

type Sobre = { readonly success?: unknown; readonly data?: ReadonlyArray<Fila>; readonly message?: unknown }

function jsonDe(cuerpo: string): Sobre {
  try {
    const json: unknown = JSON.parse(cuerpo)
    if (json && typeof json === 'object') return json
  } catch {
    throw new CanarioError('la búsqueda del Senado no devolvió JSON')
  }
  throw new CanarioError('la búsqueda del Senado no devolvió un objeto')
}

function proyectoDe(coleccion: Coleccion, f: Fila, legislatura: string): ProyectoDeLey | undefined {
  const { id, titulo } = f
  if (!id || !titulo?.trim()) return undefined
  return {
    clase: coleccion === 'pal' ? 'acto_legislativo' : 'ley',
    fuente: 'senado',
    id: `${coleccion}-${id}`,
    numeros: [...numerosDe(f.numero_senado, 'senado', { legislatura: legislatura || (f.cuatrenio ? `cuatrenio ${f.cuatrenio}` : '') }), ...numerosDe(f.numero_camara, 'camara', { legislatura: legislatura || (f.cuatrenio ? `cuatrenio ${f.cuatrenio}` : '') })],
    legislatura: legislatura || (f.cuatrenio ? `cuatrenio ${f.cuatrenio}` : ''),
    titulo: titulo.trim(),
    autores: f.autor?.trim() ?? '',
    estadoPublicado: f.estado?.trim() ?? '',
    url: enlaceDe(coleccion, String(id)),
    documentos: [],
    comision: f.comision?.trim() || undefined,
  }
}

const legislaturaDe = (anio: number): string => `${anio}-${anio + 1}`

type EnColeccion = { readonly proyectos: ReadonlyArray<ProyectoDeLey>; readonly omitidas: number }

async function enColeccion(coleccion: Coleccion, legislatura: string, palabras: string): Promise<EnColeccion> {
  const filas = await consultar(coleccion, { legislatura, autor: '', comision: '', palabra_clave: palabras })
  const proyectos = [...filas].sort((a, b) => (b.id ?? 0) - (a.id ?? 0)).flatMap((f) => proyectoDe(coleccion, f, legislatura) ?? [])
  if (filas.length && !proyectos.length) throw new CanarioError('las filas del Senado ya no traen id y titulo')
  return { proyectos, omitidas: filas.length - proyectos.length }
}

/** Por número: se pide la legislatura que empieza ese año y, si no está, la anterior. */
async function porNumero(coleccion: Coleccion, numero: string, anio: string): Promise<EnColeccion> {
  let omitidas = 0
  for (const legislatura of [legislaturaDe(Number(anio)), legislaturaDe(Number(anio) - 1)]) {
    const r = await enColeccion(coleccion, legislatura, '')
    omitidas += r.omitidas
    const hallados = r.proyectos.filter((p) => p.numeros.some((n) => n.camara === 'senado' && esElNumero(n, numero, anio)))
    if (hallados.length) return { proyectos: hallados, omitidas }
  }
  return { proyectos: [], omitidas }
}

const notaDe = (omitidas: number, sinFiltro: boolean): string | undefined => {
  const partes = [omitidas ? `Se omitió ${omitidas === 1 ? '1 fila incompleta' : `${omitidas} filas incompletas`} del Senado.` : '', sinFiltro ? `Sin palabras ni anio el Senado solo entrega los ${TOPE_SIN_FILTRO} más recientes.` : ''].filter(Boolean)
  return partes.length ? partes.join(' ') : undefined
}

/** Los proyectos del Senado; no filtra por número ni año, así que el número se casa en local. */
export async function buscarEnSenado({ clase, numero, anio, palabras }: FiltroDeProyectos): Promise<Hallados> {
  if (palabras?.includes('/')) return { omitida: 'El Senado no admite «/» en la búsqueda (su cortafuegos la bloquea): no se consultó.' }
  if (numero && !anio) return { omitida: 'El Senado solo se puede consultar por número con anio: no se consultó.' }
  const colecciones: ReadonlyArray<Coleccion> = clase === 'ley' || clase === 'acto_legislativo' ? COLECCIONES[clase] : ['pdly', 'pal']
  const listas: ProyectoDeLey[] = []
  let omitidas = 0
  for (const c of colecciones) {
    const r = numero && anio ? await porNumero(c, numero, anio) : await enColeccion(c, anio ? legislaturaDe(Number(anio)) : '', palabras ?? '')
    listas.push(...r.proyectos)
    omitidas += r.omitidas
  }
  return { proyectos: listas, nota: notaDe(omitidas, !numero && !anio && !palabras) }
}

/** Las parejas «etiqueta, valor» de la tabla de datos de la ficha. */
function camposDe(tabla: Nodo): ReadonlyMap<string, string> {
  const campos = new Map<string, string>()
  tabla.find('tr').cada((tr) => {
    const celdas = tr.children('td').mapa((td) => td)
    celdas.forEach((celda, i) => {
      const dato = celdas[i + 1]
      if (i % 2 || !dato) return
      const completo = dato.find('span[id^="fullautor_"]')
      const valor = textoDe(completo.length ? completo : dato).replace(/\s*Ver menos\s*$/, '').trim()
      if (valor) campos.set(textoDe(celda).trim().replace(/:$/, ''), valor)
    })
  })
  return campos
}

// Cada celda es texto libre: «N/AA» o «N de AAAA» (medido el 2026-12-29).
const referenciasDe = (etapa: string, literal: string): ReadonlyArray<Documento> => {
  const porBarra = numerosDe(literal, 'senado').map((n) => `${Number(n.numero)}/${n.anio}`)
  const porDe = [...literal.matchAll(/(\d{1,4})\s+de\s+((?:19|20)\d{2})/gi)].map(([, n = '', a = '']) => `${Number(n)}/${a}`)
  const gacetas = [...new Set([...porBarra, ...porDe])]
  return gacetas.length ? gacetas.map((gaceta) => ({ etapa, gaceta })) : [{ etapa: `${etapa}: ${literal}` }]
}

function gacetasDe(pagina: Nodo, bloque: string, camara: string): ReadonlyArray<Documento> {
  const salida: Documento[] = []
  pagina.find(`#${bloque} tr`).cada((tr) => {
    const [etiquetas, datos] = [tr.find('.celda-etiqueta').mapa((n) => textoDe(n).trim()), tr.find('.celda-dato').mapa((n) => textoDe(n).trim())]
    etiquetas.forEach((etiqueta, i) => datos[i] && salida.push(...referenciasDe(`${camara}: ${etiqueta}`, datos[i])))
  })
  return salida
}

function textoRadicado(pagina: Nodo): ReadonlyArray<Documento> {
  const enlace = pagina.find('#textoRadicadoBtn').attr('data-link')?.trim()
  if (!enlace) return []
  const url = new URL(enlace, BASE)
  return url.origin === BASE ? [{ etapa: 'Texto radicado', url: url.toString() }] : []
}

function fichaDe(html: string, coleccion: Coleccion, id: string): ProyectoDeLey {
  const pagina = cargar(html)
  const titulo = textoDe(pagina.find('th').first()).trim()
  const campos = camposDe(pagina.find('table').first())
  const estado = campos.get('Estado')
  if (!titulo || !campos.has('Número Senado')) throw new CanarioError(`la ficha ${coleccion}-${id} del Senado ya no trae título y número`)
  const ley = estado && /^ley\s+\d/i.test(estado) ? estado : undefined
  return {
    clase: coleccion === 'pal' ? 'acto_legislativo' : 'ley',
    fuente: 'senado',
    id: `${coleccion}-${id}`,
    numeros: [...numerosDe(campos.get('Número Senado'), 'senado', { legislatura: campos.get('Legislatura'), fecha: campos.get('Fecha de Presentación') }), ...numerosDe(campos.get('Número Cámara'), 'camara', { legislatura: campos.get('Legislatura'), fecha: campos.get('Fecha de Presentación') })],
    legislatura: campos.get('Legislatura') ?? '',
    titulo,
    autores: campos.get('Autor') ?? '',
    estadoPublicado: estado ?? '',
    url: enlaceDe(coleccion, id),
    documentos: [...textoRadicado(pagina), ...gacetasDe(pagina, 'additionalInfo', 'Senado'), ...gacetasDe(pagina, 'additionalInfo2', 'Cámara')],
    comision: campos.get('Comisión'),
    fechas: campos.get('Fecha de Presentación'),
    leySegunFuente: ley,
  }
}

/** La ficha de un proyecto; `id` es «pdly-N» (ley) o «pal-N» (acto legislativo). */
export async function leerDeSenado(id: string): Promise<ProyectoDeLey> {
  const coleccion: Coleccion = id.startsWith('pal-') ? 'pal' : 'pdly'
  const numero = id.slice(coleccion.length + 1)
  const { cuerpo } = await pedirOk('La ficha del proyecto en el Senado', enlaceDe(coleccion, numero))
  if (cuerpo.includes(SIN_PROYECTO)) throw new ArgumentoInvalidoError(`El Senado no tiene ningún proyecto «${id}»: usa una ref tal como la da la lista.`)
  if (/Error al cargar los detalles/i.test(cuerpo)) throw new Error('El Senado respondió con error al cargar el detalle del proyecto.')
  return fichaDe(cuerpo, coleccion, numero)
}
