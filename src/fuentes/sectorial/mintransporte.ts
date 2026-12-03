/**
 * Ministerio de Transporte.
 *
 * Dos fuentes del mismo portal, según el año pedido (medido el 2026-10-14):
 *
 * 1. La tabla de actos de «Normatividad» (`/normatividad/actos/`,
 *    `#tableActos`), para `anio` ≥ 2025 o sin `anio`: 255 filas en una página,
 *    fecha ISO, tipo «Resolucion»/«Circular» y PDF directo.
 * 2. El catálogo antiguo (`/documentos/…`), para 2008–2024: una página por año
 *    con `paginateDocs=100` y `genPagDocs=N`. Medido: resoluciones 2020 (115),
 *    2021 (153), 2022 (363), 2023 (349), 2024 (6); Direcciones Territoriales
 *    2023 (306) y 2024 (110); decretos 2016–2024 (1, 3, 3, 2, 27, 0, 4, 3, 1)
 *    y la raíz de decretos 2008–2022 (80).
 *
 * El catálogo mezcla actos con avisos, notificaciones, certificados, tablas y
 * anexos: se omiten por el nombre del archivo y se dice cuántos en la nota.
 * «Tipo de documento» es «Tipo no definido» en casi todo, así que el tipo sale
 * del nombre del archivo o de la sección, y el número del epígrafe, del nombre
 * del archivo o del radicado.
 *
 * Descartados con la petición real delante: el buscador del catálogo (exige
 * reCAPTCHA v2 y su endpoint DataTables responde 404), su enlace de descarga
 * (302 a una validación) y el archivo DSpace congelado hasta 2018. Las
 * circulares del catálogo antiguo no se incluyen.
 */
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../nucleo/parse/texto.ts'
import { pedir } from '../../nucleo/http.ts'
import { regulador, type ActoSectorial, type OpcionesSectorial, type ResultadoSectorial } from '../sectorial.ts'
import { buscarAntiguo, normaliza, ORIGEN, palabrasDe, paginar, TIMEOUT } from './mintransporte-catalogo.ts'

const PAGINA = `${ORIGEN}/normatividad/actos/`
/** Desde este año el listado vigente es la tabla de actos; antes, el catálogo antiguo. */
const ANIO_TABLA = 2025
/** Fecha ISO de la columna «Fecha de expedición»; de ella sale el año del acto. */
const FECHA_ISO = /^((?:19|20)\d{2})-\d{2}-\d{2}$/

type FilaActo = { acto: ActoSectorial; tema: string }

async function buscarTabla(opts: OpcionesSectorial, anio: string, pedirFn: typeof pedir): Promise<ResultadoSectorial> {
  const r = await pedirFn(PAGINA, TIMEOUT)
  if (r.status !== 200) throw new Error(`El portal del Ministerio de Transporte respondió ${r.status}.`)

  const $ = cargar(r.cuerpo)
  const filas = $('#tableActos tbody tr')
  // Sin la tabla no hay forma de distinguir «no hay actos» de «la página cambió».
  if (!filas.length) throw new CanarioError('no se encontró la tabla #tableActos de actos administrativos')

  const todas: FilaActo[] = []
  let descartadas = 0
  filas.each((_, tr) => {
    const celdas = $(tr).children('td')
    if (celdas.length < 5) {
      descartadas++
      return
    }
    const href = celdas.eq(0).find('a[href]').attr('href') ?? ''
    const epigrafe = colapsarEspacios(celdas.eq(0).text())
    const tema = colapsarEspacios(celdas.eq(1).text())
    const numero = colapsarEspacios(celdas.eq(2).text())
    const tipo = colapsarEspacios(celdas.eq(3).text())
    const fecha = colapsarEspacios(celdas.eq(4).text())
    const anioFila = fecha.match(FECHA_ISO)?.[1] ?? ''
    if (!href || !numero || !tipo || !anioFila) {
      descartadas++
      return
    }
    todas.push({ acto: { tipo, numero, anio: anioFila, fecha, epigrafe, url: new URL(href, ORIGEN).toString() }, tema })
  })
  if (!todas.length) throw new CanarioError('ninguna fila de #tableActos tiene la forma esperada (epígrafe, tema, número, tipo, fecha ISO)')

  const palabras = palabrasDe(opts.texto)
  const categoria = opts.categoria ? normaliza(opts.categoria).trim() : ''
  const coinciden = todas.filter(({ acto, tema }) => {
    if (anio && acto.anio !== anio) return false
    if (categoria && !normaliza(acto.tipo).includes(categoria)) return false
    if (palabras.length) {
      const hay = normaliza(`${acto.epigrafe} ${tema} ${acto.numero}`)
      if (!palabras.every((p) => hay.includes(p))) return false
    }
    return true
  })

  const { items, aviso } = paginar(coinciden.map((f) => f.acto), opts)
  const avisos: string[] = []
  if (aviso) avisos.push(aviso)
  if (!anio) avisos.push('Sin anio solo se consulta la tabla de actos 2025–2026. Para 2016–2024 indica anio: el catálogo antiguo se lee por año.')
  if (descartadas) avisos.push(`${descartadas} fila(s) de la tabla no tienen la forma esperada y se omitieron.`)

  return { items, total: coinciden.length, url: PAGINA, ...(avisos.length ? { nota: avisos.join(' ') } : {}) }
}

export async function buscar(opts: OpcionesSectorial, deps: { pedir?: typeof pedir } = {}): Promise<ResultadoSectorial> {
  const pedirFn = deps.pedir ?? pedir
  const anio = opts.anio?.trim() ?? ''
  if (anio && !/^\d{4}$/.test(anio)) throw new Error(`anio debe tener cuatro dígitos (AAAA); llegó «${anio}».`)
  if (anio && Number(anio) < ANIO_TABLA) return buscarAntiguo(opts, Number(anio), pedirFn)
  return buscarTabla(opts, anio, pedirFn)
}

export default regulador({
  id: 'mintransporte',
  nombre: 'Ministerio de Transporte',
  sector: 'transporte, tránsito e infraestructura',
  portal: PAGINA,
  tiposDocumento: ['Resolucion', 'Decreto', 'Circular'],
  advertencia:
    'Cubre la tabla de actos del portal (2025–2026, 255 filas, medidas el 2026-10-14) y el catálogo antiguo de ' +
    'resoluciones (2020–2024) y decretos (2016–2024) por año, más decretos de 2008–2022 de la raíz de decretos ' +
    'cuando se pide anio ≤ 2022. NO cubre actos de antes de 2016 (salvo decretos de 2008–2015 de la raíz), ' +
    'circulares del catálogo antiguo, proyectos de acto, conceptos jurídicos ni el archivo histórico de DSpace ' +
    '(web.mintransporte.gov.co/jspui, hasta 2018). 2025 se consulta solo en la tabla. «texto» busca en el epígrafe, ' +
    'el número y el nombre del archivo; sin anio solo busca en la tabla. El número es el del acto cuando aparece en ' +
    'el epígrafe; si no, el radicado del archivo. Los enlaces de la tabla son PDF; los del catálogo antiguo apuntan a la ' +
    'página del año porque su descarga exige validación. Este adaptador no lee el contenido de los documentos.',
  buscar,
})
