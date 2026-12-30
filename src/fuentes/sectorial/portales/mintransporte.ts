import { leerActo } from '../../../nucleo/documento/lectura.ts'
import { fechaDmy, primerAnio } from '../../../nucleo/fecha.ts'
import { pedirBytes, pedirOk } from '../../../nucleo/http/index.ts'
import type { Lectura } from '../../../nucleo/norma/fuente.ts'
import { filtrarPorTipo, tipoCompatible } from '../../../nucleo/norma/identidad.ts'
import { CanarioError, LecturaBloqueadaError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { paraComparar } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial, type OpcionesSectorial, type ResultadoSectorial, acto, leerUnaVez, limpio, porAnio } from '../adaptador.ts'
import { actosCompilados, conOtrasVias, radicadoDe } from '../compilacion.ts'
import { cancilleria, comoCancilleria } from './normogramas.ts'

const MINTRANSPORTE = 'https://mintransporte.gov.co'
const DSPACE = 'https://web.mintransporte.gov.co'
const ACTOS = `${MINTRANSPORTE}/normatividad/actos/`
const PLAZO = 90_000
const ANIO_DSPACE = 2018
const PAGINAS_MAXIMAS = 8
const ANIO_TABLA = 2025

const CATALOGO: Readonly<Record<string, { res?: string; dec: string; dt?: string }>> = {
  2016: { dec: '287' },
  2017: { dec: '302' },
  2018: { dec: '313' },
  2019: { dec: '355' },
  2020: { res: '479', dec: '481' },
  2021: { res: '559', dec: '745' },
  2022: { res: '671', dec: '746' },
  2023: { res: '811', dec: '902', dt: '839' },
  2024: { res: '992', dec: '954', dt: '912' },
}

// Permisos de teletrabajo de una persona, con su nombre en el epígrafe: no son normas.
const DE_UN_SERVIDOR = /teletrabajo\b.*\b(?:al?|la|el)\s+servidor(?:a)?\b/i
// Un acto de otro año subido a la carpeta de este: «… - Mayo 26 de 2015».
const FECHA_FINAL = /(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s+\d{1,2}\s+de\s+((?:19|20)\d{2})\W*$/i
const RUIDO = /notific|certific|aviso|prueba de envio|\btabla\b|anexo|checklist|lista-de|oficio|invitaci|manual|circular|cronograma/i
const NUMERO_EPIGRAFE = /^\W*(?:resoluci[oó]n|decreto)\s*(?:n[uú]mero|n[º°o.]|no\.?|n\.?)?\s*[:.]?\s*(\d[\d.]*)/i
const NUMERO_ARCHIVO = /(?:decreto|resoluci[oó]n|n[uú]mero|n[º°o]|\bno\.?)\s*[:.]?\s*(\d+)/i

type Seccion = { readonly nombre: string; readonly ruta: string; readonly porDefecto: 'Resolución' | 'Decreto' }
type DocumentoAntiguo = ActoSectorial & { readonly archivo: string; readonly carpeta: string }

const contiene = (hay: string, texto = ''): boolean => paraComparar(texto).split(/\s+/).every((w) => paraComparar(hay).includes(w))
const carpetaDe = (ruta: string): string => {
  const cola = ruta.split('/').filter(Boolean).at(-1) ?? ''
  return /^\d{4}$/.test(cola) ? cola : ''
}

function seccionesDe(anio: string): Seccion[] {
  const ids = CATALOGO[anio]
  const ruta = (id: string, slug: string): string => `/documentos/${id}/${slug}/`
  return [
    ids?.res && { nombre: `Resoluciones ${anio}`, ruta: ruta(ids.res, anio), porDefecto: 'Resolución' as const },
    ids && { nombre: `Decretos ${anio}`, ruta: ruta(ids.dec, anio), porDefecto: 'Decreto' as const },
    anio <= '2022' && { nombre: 'Decretos (raíz, 2008–2022)', ruta: ruta('13', 'decretos'), porDefecto: 'Decreto' as const },
    ids?.dt && { nombre: `Resoluciones Direcciones Territoriales ${anio}`, ruta: ruta(ids.dt, `resoluciones-direcciones-territoriales-${anio}`), porDefecto: 'Resolución' as const },
    anio === '2024' && { nombre: 'Decretos 2024 (contiene resoluciones)', ruta: ruta('910', 'decretos-2024'), porDefecto: 'Resolución' as const },
  ].filter((s): s is Seccion => Boolean(s))
}

const paginaAntigua = leerUnaVez(async (s: Seccion, cual: number): Promise<{ docs: DocumentoAntiguo[]; paginas: number }> => {
  const pagina = cargar((await pedirOk('El catálogo de Mintransporte', `${MINTRANSPORTE}${s.ruta}?genPagDocs=${cual}&paginateDocs=100`, { plazo: PLAZO })).cuerpo)
  const paginas = Math.max(1, ...pagina.find('a[href*="genPagDocs="]').mapa((a) => Number(/genPagDocs=(\d+)/.exec(a.attr('href') ?? '')?.[1] ?? 1)))
  const nombres = pagina.find('strong.nombre')
  const descargas = new Map(
    pagina.find('a[href*="lFuncion=descargar"]').mapa((a) => {
      const archivo = /Descargar\s+(.+?)\s*$/i.exec(limpio(a))?.[1]
      return archivo ? ([archivo, a.attr('href') ?? ''] as const) : null
    }).filter((e): e is readonly [string, string] => Boolean(e?.[1])),
  )
  if (nombres.length && !descargas.size) throw new CanarioError('el catálogo de Mintransporte ya no enlaza la descarga de sus documentos')
  const docs = nombres.mapa((nombre, i): DocumentoAntiguo | null => {
    // El bloque de un documento es su ficha; si el portal la deja de marcar, el mayor ancestro que no pisa al vecino.
    const ficha = nombre.closest('.infoDocumentos')
    const vecinos = [...(i ? [nombres.eq(i - 1)] : []), nombres.eq(i + 1)]
    let bloque = ficha.length ? ficha : nombre
    while (!ficha.length && bloque.parent().length && !vecinos.some((v) => bloque.parent().contiene(v))) bloque = bloque.parent()
    const campo = new Map(bloque.find('strong.title').mapa((t) => [limpio(t), limpio(t.parent().next())]))
    const archivo = limpio(nombre)
    const fechas = campo.get('Fechas') ?? ''
    const fecha = fechaDmy(/Expedici[oó]n:?\s*(\d{2}\/\d{2}\/\d{4})/i.exec(fechas)?.[1] ?? fechas)
    if (!fecha) return null
    const epigrafe = (campo.get('Descripción') ?? '').replace(/^["“”\s]+/, '')
    const esDecreto = /^\W*decreto/i.test(archivo) || /^\W*decreto/i.test(epigrafe)
    const href = descargas.get(archivo) ?? bloque.find('a[href*="lFuncion=descargar"]').attr('href')
    return {
      archivo,
      tipo: esDecreto ? 'Decreto' : /resol/i.test(archivo) ? 'Resolución' : s.porDefecto,
      numero: (NUMERO_EPIGRAFE.exec(epigrafe) ?? NUMERO_ARCHIVO.exec(archivo) ?? /^\W*R\.?\s*(\d{6,})/i.exec(archivo))?.[1] ?? archivo.replace(/\.pdf$/i, ''),
      anio: carpetaDe(s.ruta) || (FECHA_FINAL.exec(epigrafe)?.[1] ?? fecha.slice(0, 4)),
      fecha,
      epigrafe,
      url: href ? new URL(href, MINTRANSPORTE).toString() : `${MINTRANSPORTE}${s.ruta}`,
      carpeta: carpetaDe(s.ruta),
    }
  })
  return { docs, paginas }
})

async function leerCatalogo(secciones: ReadonlyArray<Seccion>): Promise<{ docs: DocumentoAntiguo[]; sinLeer: string[] }> {
  const docs: DocumentoAntiguo[] = []
  const sinLeer: string[] = []
  let restantes = PAGINAS_MAXIMAS
  for (const s of secciones) {
    let paginas = 1
    let leidas = 0
    for (; leidas < paginas && restantes > 0; leidas++, restantes--) {
      const r = await paginaAntigua(s, leidas + 1)
      docs.push(...r.docs)
      if (!leidas) paginas = r.paginas
    }
    if (leidas < paginas) sinLeer.push(s.nombre)
  }
  return { docs, sinLeer }
}

const masPaginas = (total: number, limite: number): string | false => total > limite && `Coinciden ${total}; se muestran ${limite} (página 1). Sube limite (hasta 50) o afina las palabras.`

async function buscarAntiguo(anio: string, { texto, tipo, limite }: OpcionesSectorial): Promise<ResultadoSectorial> {
  const secciones = seccionesDe(anio)
  const { docs, sinLeer } = await leerCatalogo(secciones)
  const utiles = docs.filter((d) => !RUIDO.test(d.archivo))
  const vistos = new Set<string>()
  const coinciden = utiles
    .filter((d) => (d.carpeta === anio || d.anio === anio) && vistos.size < vistos.add(`${d.fecha}|${d.archivo}`).size)
    .filter((d) => (!tipo || tipoCompatible(tipo, d.tipo)) && contiene(`${d.epigrafe} ${d.numero} ${d.archivo}`, texto))
    .sort((a, b) => b.fecha.localeCompare(a.fecha))
  const avisos = [
    !secciones.length && `El catálogo antiguo no tiene secciones para ${anio}.`,
    masPaginas(coinciden.length, limite),
    sinLeer.length && `Consulta parcial: el tope es ${PAGINAS_MAXIMAS} páginas del catálogo por llamada y no se leyeron completas: ${sinLeer.join('; ')}. Acota con categoria para leer menos secciones.`,
    docs.length > utiles.length && `${docs.length - utiles.length} entrada(s) del catálogo son avisos, notificaciones, certificados, tablas o anexos y se omitieron.`,
  ]
  return { items: coinciden.slice(0, limite), total: coinciden.length, nota: avisos.filter(Boolean).join(' ') }
}

const tablaDeActos = leerUnaVez(async () => {
  const pagina = cargar((await pedirOk('El portal del Ministerio de Transporte', ACTOS, { plazo: PLAZO })).cuerpo)
  const filas = pagina.find('#tableActos tbody tr')
  const temas = new Map<ActoSectorial, string>()
  filas.cada((tr) => {
    const celdas = tr.children('td')
    const [epigrafe, tema, numero, rotulo, fecha] = [0, 1, 2, 3, 4].map((i) => limpio(celdas.eq(i))) as [string, string, string, string, string]
    const href = celdas.eq(0).find('a[href]').attr('href')
    if (!href || !numero || !rotulo || !/^(?:19|20)\d{2}-\d{2}-\d{2}$/.test(fecha)) return
    const tipo = /^resolucion$/i.test(rotulo) ? 'Resolución' : rotulo
    temas.set({ tipo, numero, anio: fecha.slice(0, 4), fecha, epigrafe, url: new URL(href, MINTRANSPORTE).toString() }, tema)
  })
  if (!filas.length) throw new CanarioError('no se encontró la tabla #tableActos de actos administrativos')
  if (!temas.size) throw new CanarioError('ninguna fila de #tableActos tiene la forma esperada (epígrafe, tema, número, tipo, fecha ISO)')
  return { temas, omitidas: filas.length - temas.size }
})

export const mintransporte = regulador({
  id: 'mintransporte',
  nombre: 'Ministerio de Transporte',
  cobertura: 'transporte, tránsito e infraestructura; tipos: Resolucion, Decreto, Circular.',
  advertencia: 'Cubre la tabla de actos del portal (2025–2026, 255 filas, medidas el 2026-10-14) y el catálogo antiguo de resoluciones (2020–2024) y decretos (2016–2024) por año, más decretos de 2008–2022 de la raíz de decretos cuando se pide anio ≤ 2022. NO cubre actos de antes de 2016 (salvo decretos de 2008–2015 de la raíz y lo que hallen las otras vías), circulares del catálogo antiguo, proyectos de acto ni conceptos jurídicos. 2025 se consulta solo en la tabla. «texto» busca en el epígrafe, el número y el nombre del archivo; sin anio solo busca en la tabla. El número es el del acto cuando aparece en el epígrafe; si no, el radicado del archivo. Los PDF de 2025–2026 se leen del portal. El PDF del catálogo antiguo redirige a reCAPTCHA (medido el 2026-12-30): si el mismo acto está en la compilación jurídica de la Cancillería o, hasta 2018, en el repositorio DSpace del Ministerio, la ref apunta a ese texto o PDF. Si no está, la lectura informa el bloqueo y el enlace oficial.',
  portal: ACTOS,
  dominiosDocumento: [MINTRANSPORTE, DSPACE, 'https://cancilleria.gov.co', 'https://www.cancilleria.gov.co'],
  async buscar(o) {
    const base = await buscarEnPortal(o)
    return o.texto ? conOtrasVias(base, o, [() => deCompilacion(o), () => deDspace(o)]) : base
  },
  leer: leerMintransporte,
})

async function buscarEnPortal(o: OpcionesSectorial): Promise<ResultadoSectorial> {
  const { anio, texto, tipo, limite } = o
  if (anio && Number(anio) < ANIO_TABLA) return buscarAntiguo(anio, o)
  const { temas, omitidas } = await tablaDeActos()
  const coinciden = filtrarPorTipo(porAnio([...temas.keys()], anio), tipo).filter((a) => !DE_UN_SERVIDOR.test(a.epigrafe) && contiene(`${a.epigrafe} ${temas.get(a)} ${a.numero}`, texto))
  const avisos = [
    masPaginas(coinciden.length, limite),
    !anio && `Sin anio solo se consulta la tabla de actos recientes (desde ${ANIO_TABLA}). Para 2016–2024 indica anio: el catálogo antiguo se lee por año.`,
    omitidas && `${omitidas} fila(s) de la tabla no tienen la forma esperada y se omitieron.`,
  ]
  return { items: coinciden.slice(0, limite), total: coinciden.length, nota: avisos.filter(Boolean).join(' ') }
}

const ORIGEN_MT = {
  nombre: 'Ministerio de Transporte',
  dominios: [MINTRANSPORTE, DSPACE, 'https://cancilleria.gov.co', 'https://www.cancilleria.gov.co'],
}

// El número corto no aparece en el texto de un acto publicado con radicado: «17145» no halla la Resolución 20233040017145 (medido el 2026-12-30).
async function deCompilacion(o: OpcionesSectorial): Promise<ActoSectorial[]> {
  const entidad = { nombre: 'Mintransporte', patron: /transporte/i }
  const hallados = await actosCompilados(entidad, o)
  const { numero = '', anio } = o
  if (hallados.length || !anio || !/^\d{1,7}$/.test(numero)) return hallados
  return actosCompilados(entidad, { ...o, texto: radicadoDe(numero, anio) })
}

// El repositorio mezcla proyectos, anexos y circulares sueltas: solo es un acto el que titula con su tipo y su número (medido el 2026-12-30).
const TITULO_DSPACE = /^\s*(resoluci[oó]n|decreto|circular)\s+(?:n[uú]mero\s+|n[º°o]?\.?\s*)?0*(\d+)\b(.*)$/i

function actoDeDspace(titulo: string, url: string): ActoSectorial | null {
  const [, rotulo, numero, resto = ''] = TITULO_DSPACE.exec(titulo) ?? []
  if (!rotulo || !numero) return null
  const tipo = /^d/i.test(rotulo) ? 'Decreto' : /^c/i.test(rotulo) ? 'Circular' : 'Resolución'
  return acto({ tipo, numero, anio: primerAnio(resto), epigrafe: titulo, url })
}

async function deDspace({ texto, numero, tipo = '', anio, limite }: OpcionesSectorial): Promise<ActoSectorial[]> {
  if (!texto || (anio && Number(anio) > ANIO_DSPACE)) return []
  // El repositorio titula «RESOLUCION 0001348-2015»: «1348» no la halla y «0001348» sí (medido el 2026-12-30).
  const consulta = numero && !/^decreto/i.test(tipo) ? numero.padStart(7, '0') : texto
  const pagina = cargar((await pedirOk('El repositorio de Mintransporte', `${DSPACE}/jspui/simple-search?query=${encodeURIComponent(consulta)}`, { plazo: PLAZO })).cuerpo)
  const fichas = pagina
    .find('a[href*="/jspui/handle/001/"]')
    .mapa((a) => actoDeDspace(limpio(a), new URL(a.attr('href') ?? '', DSPACE).toString()))
    .filter((a) => (!tipo || tipoCompatible(tipo, a.tipo)) && (!anio || !a.anio || a.anio === anio) && (!numero || a.numero === numero))
  const actos: ActoSectorial[] = []
  for (const a of fichas.slice(0, limite)) {
    const ficha = cargar((await pedirOk('El repositorio de Mintransporte', a.url, { plazo: PLAZO })).cuerpo)
    const pdf = ficha.find('a[href*="bitstream"]').mapa((e) => e.attr('href') ?? '').find((h) => /\.pdf(?:$|\?)/i.test(h))
    if (pdf) actos.push({ ...a, url: new URL(pdf, DSPACE).toString() })
  }
  return actos
}

async function leerDescarga(pedida: string): Promise<Lectura> {
  const { status, datos } = await pedirBytes(pedida)
  if (status === 200 && datos.subarray(0, 1024).includes('%PDF-')) return leerActo(ORIGEN_MT, pedida)
  throw new LecturaBloqueadaError(
    `El catálogo antiguo de Mintransporte redirige la descarga a una validación interactiva reCAPTCHA (medido el 2026-12-30). Abre el enlace oficial en el navegador: ${pedida}. Si el acto está en la compilación jurídica o en el repositorio hasta 2018, búscalo por número y año con institucion="mintransporte".`,
  )
}

async function leerMintransporte(pedida: string): Promise<Lectura> {
  if (/\/documentos\/\d+\//i.test(pedida) || /lFuncion=validar\b/i.test(pedida)) {
    throw new LecturaBloqueadaError(
      `Ese enlace del catálogo antiguo de Mintransporte no identifica un PDF legible aquí. Abre el enlace oficial en el navegador: ${pedida}. Busca el acto por número y año con institucion="mintransporte".`,
    )
  }
  if (/lFuncion=descargar\b/i.test(pedida)) return leerDescarga(pedida)
  if (/cancilleria\.gov\.co/i.test(pedida) && cancilleria.leer) return cancilleria.leer(comoCancilleria(pedida))
  return leerActo(ORIGEN_MT, pedida)
}
