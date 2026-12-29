import { Memoria } from '../../nucleo/cache/memoria.ts'
import type { Nodo } from '../../nucleo/html/index.ts'
import { exigirOrigen, formulario, type Origen, pedir, pedirOk } from '../../nucleo/http/index.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar, textoDe } from '../../nucleo/parse/limpieza.ts'
import { type Documento, esElNumero, type FiltroDeProyectos, type Hallados, numerosDe, type ProyectoDeLey, sinCeros } from './tipos.ts'

const BASE = 'https://www.camara.gov.co'
export const ORIGEN_CAMARA: Origen = { nombre: 'la Cámara de Representantes', dominios: [BASE] }
const API = `${BASE}/wp-admin/admin-ajax.php`
const LISTADO = `${BASE}/proyectos-de-ley/`
const FILAS = 100
const TTL_NONCE_MS = 60 * 60_000

// Ids del desplegable de legislaturas de /proyectos-de-ley/, por año en que empiezan (medido el 2026-12-29).
const LEGISLATURAS: Readonly<Record<string, string>> = {
  2008: '14', 2009: '19', 2010: '18', 2011: '17', 2012: '16', 2013: '15', 2014: '12', 2015: '11', 2016: '10', 2017: '9',
  2018: '8', 2019: '7', 2020: '6', 2021: '5', 2022: '1', 2023: '2', 2024: '3', 2025: '13', 2026: '20',
}

type Fila = {
  readonly nro_camara?: string | null
  readonly nro_senado?: string | null
  readonly titulo?: string | null
  readonly tipo?: string | null
  readonly estado?: string | null
  readonly vigencia?: string | null
  readonly link_web?: string | null
  readonly autores_pack?: string | null
  readonly otros_autores?: string | null
}

const nonces = new Memoria<{ readonly valor: string }>({ entradas: 1 })

async function nonce(): Promise<string> {
  const guardado = nonces.obtener('camara')
  if (guardado) return guardado.valor
  const { cuerpo } = await pedirOk('La página de proyectos de la Cámara', LISTADO)
  const valor = /PL_NONCE\s*:\s*"(\w+)"/.exec(cuerpo)?.[1]
  if (!valor) throw new CanarioError('la página de proyectos de la Cámara ya no trae PL_NONCE')
  return nonces.poner('camara', { valor }, TTL_NONCE_MS).valor
}

type Respuesta = { readonly items: ReadonlyArray<Fila>; readonly total: number }

async function consultar(campos: Readonly<Record<string, string>>): Promise<Respuesta> {
  // Los filtros sin usar van «All» y la comisión vacía: con «All» en la comisión el portal devuelve un vacío falso (medido el 2026-12-29).
  const todos = {
    action: 'get_proyectos_ley_page', _ajax_nonce: await nonce(), page: '1', per_page: String(FILAS), term: '', comision: '', tipo: 'All',
    estado: 'All', origen: 'All', legislatura: 'All', ley_numero: '', ley_fecha: '', comision_adv: 'All', ...campos,
  }
  const r = await pedir(API, { plazo: 40_000, accept: 'application/json', ...formulario(todos) })
  if (r.status !== 200) throw new Error(`La Cámara respondió HTTP ${r.status} al buscar proyectos.`)
  return respuestaDe(r.cuerpo)
}

function respuestaDe(cuerpo: string): Respuesta {
  const json = jsonDe(cuerpo)
  if (json.success !== true) throw new Error('La Cámara respondió con error a la búsqueda de proyectos.')
  const { items, total, debug } = json.data ?? {}
  if (debug) throw new Error(`La Cámara rechazó la consulta (${debug.reason ?? 'sin motivo'}): no es un vacío.`)
  if (!Array.isArray(items) || typeof total !== 'number') throw new CanarioError('la búsqueda de proyectos de la Cámara ya no trae items y total')
  return { items, total }
}

type Sobre = { readonly success?: unknown; readonly data?: { readonly items?: ReadonlyArray<Fila>; readonly total?: unknown; readonly debug?: { readonly reason?: string } } }

function jsonDe(cuerpo: string): Sobre {
  try {
    const json: unknown = JSON.parse(cuerpo)
    if (json && typeof json === 'object') return json
  } catch {
    throw new CanarioError('la búsqueda de proyectos de la Cámara no devolvió JSON')
  }
  throw new CanarioError('la búsqueda de proyectos de la Cámara no devolvió un objeto')
}

const nombresDe = (paquete: string | null | undefined): ReadonlyArray<string> => (paquete ?? '').split('::').flatMap((a) => a.split('||')[1]?.trim() || [])

function proyectoDe(f: Fila): ProyectoDeLey {
  const { link_web: id, titulo } = f
  if (!id || !titulo?.trim()) throw new CanarioError('las filas de proyectos de la Cámara ya no traen link_web y titulo')
  const otros = f.otros_autores?.trim()
  return {
    clase: f.tipo === 'Acto Legislativo' ? 'acto_legislativo' : 'ley',
    fuente: 'camara',
    id,
    numeros: [...numerosDe(f.nro_camara, 'camara', { legislatura: f.vigencia?.trim() }), ...numerosDe(f.nro_senado, 'senado', { legislatura: f.vigencia?.trim() })],
    // El campo «vigencia» de este portal es la legislatura, no una vigencia.
    legislatura: f.vigencia?.trim() ?? '',
    titulo: titulo.trim(),
    autores: [...nombresDe(f.autores_pack), ...(otros ? [otros] : [])].join(', '),
    estadoPublicado: f.estado?.trim() ?? '',
    url: `${BASE}/${id}/`,
    documentos: [],
  }
}

/** Los proyectos que la Cámara lista para el filtro; el tipo y el número se rematan en local. */
export async function buscarEnCamara({ clase, numero, anio, palabras }: FiltroDeProyectos): Promise<Hallados> {
  const legislatura = !numero && anio ? LEGISLATURAS[anio] : 'All'
  if (!legislatura) return { omitida: `La Cámara lista por legislatura desde 2008-2009 y no conozco la que empieza en ${anio}: no se consultó.` }
  const term = numero ? `${sinCeros(numero).padStart(3, '0')}/${anio ?? ''}` : (palabras ?? '')
  const tipo = clase === 'acto_legislativo' ? '3' : 'All'
  const { items, total } = await consultar({ term, legislatura, tipo })
  const proyectos = items.map(proyectoDe).filter((p) => (!clase || p.clase === clase) && (!numero || p.numeros.some((n) => esElNumero(n, numero, anio))))
  const acotada = clase === 'ley' || numero ? ' antes de filtrar en local' : ''
  return { proyectos, declarados: total, nota: total > items.length ? `La Cámara declara ${total} coincidencias${acotada}; se miraron las ${items.length} primeras.` : undefined }
}

const valorDe = (n: Nodo): string | undefined => {
  const t = textoDe(n).trim()
  return t && !/^[-—]$/.test(t) ? t : undefined
}

/** Las tarjetas «etiqueta: valor» de la ficha; en «No. de Proyecto» van los dos números. */
function tarjetasDe(pagina: Nodo): { readonly numeros: ProyectoDeLey['numeros']; readonly campo: ReadonlyMap<string, string>; readonly fechas: string } {
  const campo = new Map<string, string>()
  const numeros: Array<ProyectoDeLey['numeros'][number]> = []
  const fechas: string[] = []
  pagina.find('.pl-nums-group').cada((grupo) => {
    const titulo = textoDe(grupo.find('.pl-nums-title'))
    grupo.find('.pl-kpi-card').cada((c) => {
      const [etiqueta, valor] = [textoDe(c.find('.pl-kpi-label')).trim(), valorDe(c.find('.pl-kpi-value'))]
      if (!valor) return
      if (titulo.startsWith('No. de Proyecto')) numeros.push(...numerosDe(valor, etiqueta === 'Senado' ? 'senado' : 'camara', { legislatura: campo.get('Legislatura') }))
      else if (titulo.startsWith('Fecha de Radicación')) fechas.push(`${etiqueta} ${valor}`)
      else if (!campo.has(etiqueta)) campo.set(etiqueta, valor)
    })
  })
  // «Tipo de ley» queda fuera de `.pl-nums-group` (medido el 2026-12-29).
  pagina.find('.pl-kpi-card').cada((c) => {
    const [etiqueta, valor] = [textoDe(c.find('.pl-kpi-label')).trim(), valorDe(c.find('.pl-kpi-value'))]
    if (etiqueta === 'Tipo de ley' && valor && !campo.has(etiqueta)) campo.set(etiqueta, valor)
  })
  return { numeros, campo, fechas: fechas.join(', ') }
}

const comisionDe = (pagina: Nodo): string =>
  pagina
    .find('.pl-card')
    .mapa((c) => (textoDe(c.find('.pl-title')).trim().startsWith('Comisión') ? valorDe(c.find('.pl-body')) : undefined))
    .filter((v): v is string => Boolean(v))
    .join(', ')

function enlaceDe(href: string | undefined): string | undefined {
  if (!href || !/\.(?:pdf|docx?)(?:$|[?#])/i.test(href) || !href.startsWith(`${BASE}/wp-content/`)) return undefined
  return exigirOrigen(ORIGEN_CAMARA, href)
}

function documentosDe(bloque: Nodo, etapa: string): ReadonlyArray<Documento> {
  const salida: Documento[] = []
  bloque.find('a').cada((a) => {
    const url = enlaceDe(a.attr('href'))
    const gaceta = /gaceta\D{0,12}(\d{1,4}\s*(?:\/|del?\s+)\d{4})/i.exec(textoDe(a))?.[1]?.replace(/\s*(?:del?\s+|\/)\s*/i, '/')
    if (url || gaceta) salida.push({ etapa, url, gaceta })
  })
  return salida
}

function publicacionesDe(pagina: Nodo): ReadonlyArray<Documento> {
  const principales = documentosDe(pagina.find('.is-publication'), 'Publicación del proyecto')
  const porDebate: Documento[] = []
  pagina.find('details.e-n-accordion-item').cada((d) => {
    const debate = textoDe(d.find('.e-n-accordion-item-title-text')).trim()
    d.find('li.pl-pub-item').cada((li) => {
      const titulo = textoDe(li.find('.pl-pub-title')).replace(/:\s*$/, '').trim()
      // Los memoriales de ciudadanos traen nombres de particulares y no se enlazan.
      if (!/ciudadan/i.test(titulo)) porDebate.push(...documentosDe(li, `${debate}: ${titulo || 'publicación'}`))
    })
  })
  return [...principales, ...porDebate]
}

const autoresDe = (pagina: Nodo): string => pagina.find('.pl-auth-card').mapa((c) => valorDe(c.find('.pl-body'))).join(', ').replace(/\s*\n\s*/g, ', ')

function fichaDe(html: string, id: string): ProyectoDeLey {
  const pagina = cargar(html)
  const titulo = valorDe(pagina.find('.is-title .pl-body'))
  const estado = valorDe(pagina.find('.estado-valor').first())
  if (!titulo || !estado) throw new CanarioError(`la ficha ${id} de la Cámara ya no trae título y estado`)
  const { numeros, campo, fechas } = tarjetasDe(pagina)
  const ley = campo.get('Ley')
  const comision = comisionDe(pagina)
  return {
    clase: /acto legislativo/i.test(campo.get('Tipo de ley') ?? '') ? 'acto_legislativo' : 'ley',
    fuente: 'camara',
    id,
    numeros,
    legislatura: campo.get('Legislatura') ?? '',
    titulo: titulo.replace(/^["“]|["”]$/g, ''),
    autores: autoresDe(pagina),
    estadoPublicado: estado,
    url: `${BASE}/${id}/`,
    documentos: publicacionesDe(pagina),
    objeto: valorDe(pagina.find('.is-objeto .pl-body')),
    comision: comision || undefined,
    fechas: fechas || undefined,
    leySegunFuente: ley && /ley\s+\d/i.test(ley) ? ley : undefined,
  }
}

/** La ficha completa del proyecto con ese identificador de la web. */
export async function leerDeCamara(id: string): Promise<ProyectoDeLey> {
  const rechazo = (status: number): Error | undefined => (status === 404 ? new ArgumentoInvalidoError(`La Cámara no tiene ningún proyecto «${id}» (404): usa una ref tal como la da la lista.`) : undefined)
  const { cuerpo } = await pedirOk('La ficha del proyecto en la Cámara', `${BASE}/${id}/`, { seguir: ORIGEN_CAMARA, rechazo })
  return fichaDe(cuerpo, id)
}
