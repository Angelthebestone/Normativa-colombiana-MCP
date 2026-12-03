/**
 * Ministerio del Trabajo: un portlet de Liferay con las 755 filas en una sola
 * página de 1,36 MB (medido en agosto de 2026), sin paginación ni buscador. El
 * número y el año viven juntos en la celda «Norma», con formatos muy distintos.
 */
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios } from '../../nucleo/parse/texto.ts'
import { pedir } from '../../nucleo/http.ts'
import { advertenciaPortalRoto } from '../../nucleo/portal-roto.ts'
import { regulador, type ActoSectorial, type OpcionesSectorial, type ResultadoSectorial } from '../sectorial.ts'
import { enPaginaServida, fusionar, porAnio, porTexto, recorteDe, todosLosCampos } from './listado.ts'

const BASE = 'https://www.mintrabajo.gov.co'
/** «normatividad» responde 302 aquí; es la página que trae las tablas. */
const RUTA = '/web/guest/marco-legal'

/** La alternativa `^` rescata los decretos, cuya celda empieza por el número pelado. */
const NUMERO = /(?:^|\b(?:n[°o]\.?|no\.?|circular|decreto|resoluci[oó]n|ley)\s*)([\d]{2,6})\b/i
const ANIO = /\b((?:19|20)\d{2})\b/
const ANIO_TRAS_DE = /\bde\s+((?:19|20)\d{2})\b/i

/** Las páginas por año usan celdas planas; «marco legal» usa `td[data-label]`. */
const celda = ($tr: ReturnType<ReturnType<typeof cargar>>, i: number): string => {
  const conLabel = $tr.find('td[data-label]').eq(i)
  return colapsarEspacios((conLabel.length ? conLabel : $tr.find('td').eq(i)).text())
}

export async function buscar(opts: OpcionesSectorial, deps: { pedir?: typeof pedir } = {}): Promise<ResultadoSectorial> {
  const url = `${BASE}${RUTA}`
  const r = await (deps.pedir ?? pedir)(url, 90_000)
  // Si llega aquí, la página cambió: un vacío se leería como «no hay normativa».
  if (r.status === 302) throw new CanarioError('la página de normatividad del Mintrabajo redirige (302) a otra ruta')
  if (r.status !== 200) throw new Error(`El portal del Mintrabajo respondió ${r.status}.`)

  const $ = cargar(r.cuerpo)
  const filas = $('table tbody tr').filter((_, tr) => {
    const $tr = $(tr)
    return $tr.find('td').length >= 5 && /norma|circular|decreto|resoluci[oó]n|ley/i.test(colapsarEspacios($tr.text()))
  })
  if (!filas.length) throw new CanarioError('no se encontró ninguna fila de norma en el marco legal')

  const items: ActoSectorial[] = []
  filas.each((_, tr) => {
    const $tr = $(tr)
    const tipo = celda($tr, 0)
    const norma = celda($tr, 1)
    const epigrafe = celda($tr, 2)
    const fecha = celda($tr, 3)
    // Filas viejas traen «Descargar» sin href: el acto sin enlace se descarta.
    const href = $tr.find('a[href]').attr('href') ?? ''
    if (!tipo || !norma || !href) return
    const numero = norma.match(NUMERO)?.[1] ?? ''
    const suelto = norma.match(ANIO)?.[0] ?? ''
    const anio =
      norma.match(ANIO_TRAS_DE)?.[1] ??
      (suelto && suelto !== numero ? suelto : (fecha.match(ANIO)?.[0] ?? ''))
    const hrefAbsoluto = href.startsWith('http') ? href : new URL(href, BASE).toString()
    // Se compara con la celda «Norma»: el modificatorio cita al modificado y no es discordancia.
    const aviso = advertenciaPortalRoto(`${tipo} ${norma}`, hrefAbsoluto)
    items.push({
      tipo,
      numero,
      anio,
      fecha,
      epigrafe: aviso ? `${epigrafe} ⚠ ${aviso}` : epigrafe,
      url: hrefAbsoluto,
    })
  })

  const { items: unicos, fusionadas } = fusionar(items)
  const xs = porAnio(porTexto(unicos, opts.texto, todosLosCampos), opts.anio)
  const omitidas = filas.length - items.length
  const { limite } = recorteDe(opts)
  const notas = [
    omitidas > 0 ? `Se omitieron ${omitidas} filas del portal sin enlace de descarga.` : '',
    fusionadas > 0 ? `${fusionadas} duplicado(s) fusionado(s) (la misma norma listada dos veces).` : '',
    xs.length > limite ? `Coinciden ${xs.length}; se muestran ${limite}. Sube limite para ver más.` : '',
  ].filter(Boolean)

  return {
    items: enPaginaServida(xs, limite),
    total: xs.length,
    url,
    ...(notas.length ? { nota: notas.join(' ') } : {}),
  }
}

export default regulador({
  id: 'mintrabajo',
  nombre: 'Ministerio del Trabajo',
  sector: 'trabajo, empleo y seguridad social',
  portal: `${BASE}/web/guest/normatividad`,
  tiposDocumento: ['Ley', 'Decreto', 'Resolución', 'Circular'],
  advertencia:
    'Cubre solo lo que el Mintrabajo publica en su marco legal (leyes, decretos, resoluciones y circulares ' +
    'del Ministerio). No cubre conceptos, doctrina, ni la normativa de otras entidades. El enlace de cada ' +
    'fila es de descarga (PDF o acortador): este adaptador NO lee el texto del documento. El número sale de la ' +
    'celda «Norma» del portal y a veces el propio portal lo escribe mal: la fila "Ley 2021 de 2021" enlaza el PDF ' +
    'de la Ley 2101 de 2021. Antes de citar un número, ábrelo.',
  buscar,
})
