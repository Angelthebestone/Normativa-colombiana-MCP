/**
 * El catálogo antiguo del Mintransporte (`/documentos/…`), fuente para `anio`
 * 2008–2024. Las medidas de cada sección, lo que se descartó y por qué están en
 * `mintransporte.ts`, junto a la otra mitad del portal.
 *
 * Aquí vive también lo que comparten las dos mitades —el origen, el plazo y el
 * paginador— porque esta mitad es la que además los usa.
 */
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, sinTildes } from '../../nucleo/parse/texto.ts'
import { pedir } from '../../nucleo/http.ts'
import type { ActoSectorial, OpcionesSectorial, ResultadoSectorial } from '../sectorial.ts'

export const ORIGEN = 'https://mintransporte.gov.co'
export const TIMEOUT = 90_000
/** Tope de peticiones al catálogo antiguo por llamada (incluye la primera página de cada sección). */
const TOPE_PAGINAS = 8
const POR_PAGINA = 100

export const normaliza = (s: string): string => sinTildes(s).toLowerCase()
export const palabrasDe = (texto?: string): string[] => (texto ? normaliza(texto).split(/\s+/).filter(Boolean) : [])

/** Rutas del catálogo antiguo medidas el 2026-10-14, por año. */
const ANIOS: Record<number, { res?: string; dec?: string; dt?: string }> = {
  2016: { dec: '/documentos/287/2016/' },
  2017: { dec: '/documentos/302/2017/' },
  2018: { dec: '/documentos/313/2018/' },
  2019: { dec: '/documentos/355/2019/' },
  2020: { res: '/documentos/479/2020/', dec: '/documentos/481/2020/' },
  2021: { res: '/documentos/559/2021/', dec: '/documentos/745/2021/' },
  2022: { res: '/documentos/671/2022/', dec: '/documentos/746/2022/' },
  2023: {
    res: '/documentos/811/2023/',
    dec: '/documentos/902/2023/',
    dt: '/documentos/839/resoluciones-direcciones-territoriales-2023/',
  },
  2024: {
    res: '/documentos/992/2024/',
    dec: '/documentos/954/2024/',
    dt: '/documentos/912/resoluciones-direcciones-territoriales-2024/',
  },
}
/** Raíz de decretos: 80 decretos de 2008–2022 sin página por año. */
const RAIZ_DECRETOS = '/documentos/13/decretos/'
/** «Decretos 2024»: contiene sobre todo resoluciones (2024–2025). */
const DECRETOS_2024 = '/documentos/910/decretos-2024/'

/** Avisos, notificaciones, certificados, tablas y anexos mezclados en el catálogo. */
const RUIDO = /notific|certific|aviso|prueba de envio|\btabla\b|anexo|checklist|lista-de|oficio|invitaci|manual|circular|cronograma/i
const DECRETO = /^\W*decreto/i
const NUMERO_EPIGRAFE = /^\W*(?:resoluci[oó]n|decreto)\s*(?:n[uú]mero|n[º°o.]|no\.?|n\.?)?\s*[:.]?\s*(\d[\d.]*)/i
const NUMERO_ARCHIVO = /(?:decreto|resoluci[oó]n|n[uú]mero|n[º°o]|\bno\.?)\s*[:.]?\s*(\d+)/i
const RADICADO_ARCHIVO = /^\W*R\.?\s*(\d{6,})/i
const FECHA_EXPEDICION = /Expedici[oó]n:?\s*(\d{2})\/(\d{2})\/(\d{4})/i
const FECHA_CUALQUIERA = /(\d{2})\/(\d{2})\/(\d{4})/

type Grupo = 'res' | 'dec'
type Seccion = { nombre: string; ruta: string; grupo: Grupo }
/** Documento del catálogo antiguo ya leído: fecha ISO y tipo decidido. */
type Documento = { archivo: string; tipo: string; numero: string; anio: string; fecha: string; epigrafe: string; ruta: string }

function fechaIso(texto: string): string {
  const m = texto.match(FECHA_EXPEDICION) ?? texto.match(FECHA_CUALQUIERA)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : ''
}

function tipoDe(archivo: string, epigrafe: string, grupo: Grupo): string {
  if (DECRETO.test(archivo) || DECRETO.test(epigrafe)) return 'Decreto'
  if (/resol/i.test(archivo)) return 'Resolucion'
  return grupo === 'res' ? 'Resolucion' : 'Decreto'
}

function numeroDe(archivo: string, epigrafe: string): string {
  return (
    epigrafe.match(NUMERO_EPIGRAFE)?.[1] ??
    archivo.match(NUMERO_ARCHIVO)?.[1] ??
    archivo.match(RADICADO_ARCHIVO)?.[1] ??
    archivo.replace(/\.pdf$/i, '')
  )
}

/** Secciones del catálogo antiguo que contienen el año pedido, en orden de lectura. */
function seccionesDe(anio: number, categoria: string): Seccion[] {
  const quiereRes = !categoria || categoria.includes('resol')
  const quiereDec = !categoria || categoria.includes('decre')
  const rutas = ANIOS[anio]
  const out: Seccion[] = []
  if (quiereRes && rutas?.res) out.push({ nombre: `Resoluciones ${anio}`, ruta: rutas.res, grupo: 'res' })
  if (quiereDec && rutas?.dec) out.push({ nombre: `Decretos ${anio}`, ruta: rutas.dec, grupo: 'dec' })
  if (quiereDec && anio <= 2022) out.push({ nombre: 'Decretos (raíz, 2008–2022)', ruta: RAIZ_DECRETOS, grupo: 'dec' })
  if (quiereRes && rutas?.dt) out.push({ nombre: `Resoluciones Direcciones Territoriales ${anio}`, ruta: rutas.dt, grupo: 'res' })
  if (quiereRes && anio === 2024) out.push({ nombre: 'Decretos 2024 (contiene resoluciones)', ruta: DECRETOS_2024, grupo: 'res' })
  return out
}

async function descargar(url: string, pedirFn: typeof pedir): Promise<string> {
  const r = await pedirFn(url, TIMEOUT)
  if (r.status !== 200) throw new Error(`El catálogo de Mintransporte respondió ${r.status} en ${url}.`)
  return r.cuerpo
}

/** Lee una página de año: cada documento es un bloque con `strong.nombre` y campos `strong.title`. */
function leerPagina(html: string, seccion: Seccion): { docs: Documento[]; paginas: number; ruido: number } {
  const $ = cargar(html)
  let paginas = 1
  $('a[href*="genPagDocs="]').each((_, a) => {
    const n = Number(($(a).attr('href') ?? '').match(/genPagDocs=(\d+)/)?.[1] ?? 1)
    if (n > paginas) paginas = n
  })
  const docs: Documento[] = []
  let ruido = 0
  $('strong.nombre').each((_, el) => {
    let bloque = $(el)
    while (bloque.parent().length && bloque.parent().find('strong.nombre').length === 1) bloque = bloque.parent()
    const campo = new Map<string, string>()
    bloque.find('strong.title').each((_, t) => {
      campo.set(colapsarEspacios($(t).text()), colapsarEspacios($(t).parent().next().text()))
    })
    const archivo = colapsarEspacios($(el).text())
    const fecha = fechaIso(campo.get('Fechas') ?? '')
    if (!fecha) return
    if (RUIDO.test(archivo)) {
      ruido++
      return
    }
    const epigrafe = (campo.get('Descripción') ?? '').replace(/^["“”\s]+/, '')
    docs.push({
      archivo,
      tipo: tipoDe(archivo, epigrafe, seccion.grupo),
      numero: numeroDe(archivo, epigrafe),
      anio: fecha.slice(0, 4),
      fecha,
      epigrafe,
      ruta: seccion.ruta,
    })
  })
  return { docs, paginas, ruido }
}

/** Lee las secciones en orden, sin pasar de `TOPE_PAGINAS` peticiones. */
async function leerCatalogo(
  secciones: Seccion[],
  pedirFn: typeof pedir,
): Promise<{ docs: Documento[]; ruido: number; sinLeer: string[] }> {
  const docs: Documento[] = []
  const sinLeer: string[] = []
  let ruido = 0
  let restantes = TOPE_PAGINAS
  for (const s of secciones) {
    if (restantes <= 0) {
      sinLeer.push(s.nombre)
      continue
    }
    const url = (p: number): string => `${ORIGEN}${s.ruta}?genPagDocs=${p}&paginateDocs=${POR_PAGINA}`
    restantes--
    const primera = leerPagina(await descargar(url(1), pedirFn), s)
    docs.push(...primera.docs)
    ruido += primera.ruido
    let completa = true
    for (let p = 2; p <= primera.paginas; p++) {
      if (restantes <= 0) {
        completa = false
        break
      }
      restantes--
      const pag = leerPagina(await descargar(url(p), pedirFn), s)
      docs.push(...pag.docs)
      ruido += pag.ruido
    }
    if (!completa) sinLeer.push(s.nombre)
  }
  return { docs, ruido, sinLeer }
}

export function paginar(lista: ActoSectorial[], opts: OpcionesSectorial): { items: ActoSectorial[]; aviso?: string | undefined } {
  const tope = Math.min(Math.max(opts.limite ?? 20, 1), 100)
  const pagina = Math.max(opts.pagina ?? 1, 1)
  const desde = (pagina - 1) * tope
  const items = lista.slice(desde, desde + tope)
  const aviso =
    lista.length > desde + tope ? `Coinciden ${lista.length}; se muestran ${items.length} (página ${pagina}). Sube limite o pagina para ver más.` : undefined
  return { items, aviso }
}

async function buscarAntiguo(opts: OpcionesSectorial, anio: number, pedirFn: typeof pedir): Promise<ResultadoSectorial> {
  const categoria = opts.categoria ? normaliza(opts.categoria).trim() : ''
  const palabras = palabrasDe(opts.texto)
  const secciones = seccionesDe(anio, categoria)
  const avisos: string[] = []
  if (!secciones.length) avisos.push(`El catálogo antiguo no tiene secciones para ${anio}${opts.categoria ? ` con categoría «${opts.categoria}»` : ''}.`)

  const { docs, ruido, sinLeer } = await leerCatalogo(secciones, pedirFn)

  const vistos = new Set<string>()
  const coinciden = docs
    .filter((d) => {
      if (d.anio !== String(anio)) return false
      const clave = `${d.fecha}|${d.archivo}`
      if (vistos.has(clave)) return false
      vistos.add(clave)
      if (categoria && !normaliza(d.tipo).includes(categoria)) return false
      if (palabras.length) {
        const hay = normaliza(`${d.epigrafe} ${d.numero} ${d.archivo}`)
        if (!palabras.every((p) => hay.includes(p))) return false
      }
      return true
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
    .map<ActoSectorial>((d) => ({ tipo: d.tipo, numero: d.numero, anio: d.anio, fecha: d.fecha, epigrafe: d.epigrafe, url: `${ORIGEN}${d.ruta}` }))

  const { items, aviso } = paginar(coinciden, opts)
  if (aviso) avisos.push(aviso)
  if (sinLeer.length) {
    avisos.push(
      `Consulta parcial: el tope es ${TOPE_PAGINAS} páginas del catálogo por llamada y no se leyeron completas: ${sinLeer.join('; ')}. Acota con categoria para leer menos secciones.`,
    )
  }
  if (ruido) avisos.push(`${ruido} entrada(s) del catálogo son avisos, notificaciones, certificados, tablas o anexos y se omitieron.`)

  return {
    items,
    total: coinciden.length,
    url: `${ORIGEN}${secciones[0]?.ruta ?? '/documentos/14/resoluciones/'}`,
    ...(avisos.length ? { nota: avisos.join(' ') } : {}),
  }
}

export { buscarAntiguo }
