import { fechaDmy } from '../../../nucleo/fecha.ts'
import { pedirOk } from '../../../nucleo/http/index.ts'
import { filtrarPorTipo, tipoCompatible } from '../../../nucleo/norma/identidad.ts'
import { leerActo } from '../../../nucleo/documento/lectura.ts'
import { CanarioError, LecturaBloqueadaError } from '../../../nucleo/parse/errores.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { paraComparar } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial, type OpcionesSectorial, type ResultadoSectorial, leerUnaVez, limpio, porAnio } from '../adaptador.ts'

const MINTRANSPORTE = 'https://mintransporte.gov.co'
const ACTOS = `${MINTRANSPORTE}/normatividad/actos/`
const PLAZO = 90_000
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
type DocumentoAntiguo = ActoSectorial & { readonly archivo: string }

const contiene = (hay: string, texto = ''): boolean => paraComparar(texto).split(/\s+/).every((w) => paraComparar(hay).includes(w))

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
  const docs = nombres.mapa((nombre, i): DocumentoAntiguo | null => {
    // El bloque de un documento es lo más grande que lo contiene sin contener al anterior ni al siguiente.
    const vecinos = [...(i ? [nombres.eq(i - 1)] : []), nombres.eq(i + 1)]
    let bloque = nombre
    while (bloque.parent().length && !vecinos.some((v) => bloque.parent().contiene(v))) bloque = bloque.parent()
    const campo = new Map(bloque.find('strong.title').mapa((t) => [limpio(t), limpio(t.parent().next())]))
    const archivo = limpio(nombre)
    const fechas = campo.get('Fechas') ?? ''
    const fecha = fechaDmy(/Expedici[oó]n:?\s*(\d{2}\/\d{2}\/\d{4})/i.exec(fechas)?.[1] ?? fechas)
    if (!fecha) return null
    const epigrafe = (campo.get('Descripción') ?? '').replace(/^["“”\s]+/, '')
    const esDecreto = /^\W*decreto/i.test(archivo) || /^\W*decreto/i.test(epigrafe)
    return {
      archivo,
      tipo: esDecreto ? 'Decreto' : /resol/i.test(archivo) ? 'Resolución' : s.porDefecto,
      numero: (NUMERO_EPIGRAFE.exec(epigrafe) ?? NUMERO_ARCHIVO.exec(archivo) ?? /^\W*R\.?\s*(\d{6,})/i.exec(archivo))?.[1] ?? archivo.replace(/\.pdf$/i, ''),
      anio: FECHA_FINAL.exec(epigrafe)?.[1] ?? fecha.slice(0, 4),
      fecha,
      epigrafe,
      url: `${MINTRANSPORTE}${s.ruta}`,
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
    .filter((d) => d.anio === anio && vistos.size < vistos.add(`${d.fecha}|${d.archivo}`).size)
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
  advertencia: 'Cubre la tabla de actos del portal (2025–2026, 255 filas, medidas el 2026-10-14) y el catálogo antiguo de resoluciones (2020–2024) y decretos (2016–2024) por año, más decretos de 2008–2022 de la raíz de decretos cuando se pide anio ≤ 2022. NO cubre actos de antes de 2016 (salvo decretos de 2008–2015 de la raíz), circulares del catálogo antiguo, proyectos de acto, conceptos jurídicos ni el archivo histórico de DSpace (web.mintransporte.gov.co/jspui, hasta 2018). 2025 se consulta solo en la tabla. «texto» busca en el epígrafe, el número y el nombre del archivo; sin anio solo busca en la tabla. El número es el del acto cuando aparece en el epígrafe; si no, el radicado del archivo. Los enlaces de la tabla son PDF; los del catálogo antiguo apuntan a la página del año porque su descarga exige validación. Con la ref se lee el texto del PDF o, si es un escaneo, sus páginas como imagen.',
  portal: ACTOS,
  async buscar(o) {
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
  },
  leer(pedida) {
    if (/\/documentos\/\d+\/|lFuncion=(?:descargar|validar)\b/i.test(pedida)) {
      throw new LecturaBloqueadaError(
        `El catálogo antiguo de Mintransporte bloquea la descarga automática de sus PDF (redirige a una validación interactiva reCAPTCHA en lFuncion=validar). Abre el enlace oficial en el navegador: ${pedida}. Para leer leyes y decretos nacionales, búscalos por tipo, número y año sin institución.`,
      )
    }
    return leerActo(mintransporte, pedida)
  },
})
