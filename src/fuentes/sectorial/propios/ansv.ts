import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { tipoCompatible } from '../../../nucleo/norma/identidad.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import type { ActoSectorial } from '../adaptador.ts'
import { esActoDePersonal } from '../actos_personal.ts'
import { deListado, porAnio, recorteDe } from '../listado.ts'

const ANSV = 'https://ansv.gov.co'

type Ruta = { readonly tipo: string; readonly ruta: string }

const RUTAS: ReadonlyArray<Ruta> = [
  { tipo: 'Ley', ruta: '/normativa/leyes' },
  { tipo: 'Decreto', ruta: '/normativa/decretos' },
  { tipo: 'Resolución', ruta: '/normativa/resoluciones' },
  { tipo: 'Acuerdo', ruta: '/normativa/acuerdos' },
]

const rutasDe = (tipo: string | undefined): ReadonlyArray<Ruta> => {
  if (!tipo?.trim()) return RUTAS
  const r = RUTAS.find((x) => tipoCompatible(tipo, x.tipo))
  if (!r) {
    throw new ArgumentoInvalidoError(
      `La ANSV no publica el tipo "${tipo}" en esta fuente. Usa uno de: ${RUTAS.map((x) => x.tipo).join(', ')}.`,
    )
  }
  return [r]
}

const LISTADOS: Readonly<Record<string, string>> = {
  Ley: 'leyes',
  Decreto: 'decretos',
  Resolución: 'resoluciones',
  Acuerdo: 'acuerdos',
}

// El título repite «Tipo número de año:»; el epígrafe empieza tras ese prefijo.
const epigrafeDe = (titulo: string, numero: string): string => {
  const corte = titulo.indexOf(':')
  if (corte < 0) return titulo
  const cabecera = titulo.slice(0, corte)
  return numero && cabecera.includes(numero) ? titulo.slice(corte + 1).trim() || titulo : titulo
}

export const ansv = deListado({
  id: 'ansv',
  nombre: 'Agencia Nacional de Seguridad Vial',
  sector: 'seguridad vial: tránsito, transporte y siniestralidad',
  portal: `${ANSV}/normativa/normograma`,
  tiposDocumento: ['Ley', 'Decreto', 'Resolución', 'Acuerdo'],
  advertencia:
    'Solo cubre los cuatro listados por tipo del portal (leyes, decretos, resoluciones y acuerdos); quedan ' +
    'fuera sus circulares, conceptos, manuales, proyectos y el normograma consolidado. Los actos de personal ' +
    '(nombramientos, encargos, licencias) se omiten y la respuesta dice cuántos. Los documentos son PDF ' +
    'o ZIP; cuando una fila enlaza varios archivos se usa el primero y los anexos no se descargan. El tipo, el ' +
    'número y la fecha son los del portal; el año sale de la fecha de expedición. El texto se busca con el ' +
    'filtro del portal y el año se filtra en local: el selector de año del portal solo llega a 2023 aunque ' +
    'publica actos de 2026 (medido el 2026-12-04). Cada página del portal trae 10 filas por listado. No publica ' +
    'vigencia.',
  paginas: (o) => {
    const { pagina } = recorteDe(o)
    const params = new URLSearchParams()
    const texto = o.texto?.trim()
    if (texto) params.set('combine', texto)
    if (pagina > 1) params.set('page', String(pagina - 1))
    const sufijo = params.toString()
    return rutasDe(o.tipo).map((r) => ({ url: `${ANSV}${r.ruta}${sufijo ? `?${sufijo}` : ''}`, tipo: r.tipo }))
  },
  leer: (p) => {
    const filas = p.$('#normativas-list')
    // Con cero coincidencias Drupal no pinta el view-header ni el listado, solo el formulario de filtros.
    if (!filas.length) {
      if (p.cuerpo.includes('views-exposed-form-normativas')) return []
      throw new CanarioError(`el listado de ${p.tipo} de la ANSV (${new URL(p.url).pathname}) ya no trae sus filas (#normativas-list)`)
    }
    const items: ActoSectorial[] = []
    filas.each((_, el) => {
      const $fila = p.$(el)
      const tipo = colapsarEspacios($fila.find('.normativa-field-tipo').first().text()) || p.tipo
      const numero = colapsarEspacios($fila.find('.normativa-field-numero').first().text())
      const fecha = ($fila.find('.normativa-field-expedicion time').first().attr('datetime') ?? '').slice(0, 10)
      const titulo = colapsarEspacios($fila.find('.normativa-field-title').first().text())
      if (!numero && !titulo) return
      // Algunas filas enlazan «principal.pdf, anexo.zip»; se usa el principal.
      const enlace = ($fila.find('.normativa-field-archivo a[href]').first().attr('href') ?? '').split(',')[0]?.trim()
      const href = enlace || ($fila.find('.normativa-field-path a[href]').first().attr('href') ?? '')
      items.push({
        tipo,
        numero,
        anio: fecha.slice(0, 4),
        fecha,
        epigrafe: epigrafeDe(titulo, numero),
        url: href ? new URL(href, ANSV).toString() : p.url,
      })
    })
    return items
  },
  filtrar: (xs, o) => porAnio(xs, o.anio),
  descartar: (a) => esActoDePersonal(a.epigrafe),
  fusionar: true,
  total: ({ paginas }) => {
    const totales = paginas
      .map((p) => /Resultados \d+\s*-\s*\d+ de (\d+)/.exec(p.cuerpo)?.[1])
      .filter((n): n is string => n !== undefined)
    return totales.length ? totales.reduce((suma, n) => suma + Number(n), 0) : undefined
  },
  nota: ({ paginas, fusionadas, descartados }, o) => {
    const { pagina } = recorteDe(o)
    const rutas = rutasDe(o.tipo)
    const unica = rutas.length === 1 ? rutas[0] : undefined
    const listados = unica ? LISTADOS[unica.tipo] ?? unica.tipo.toLowerCase() : 'leyes, decretos, resoluciones y acuerdos'
    return [
      `Se consultaron ${paginas.length === 1 ? 'el listado de' : 'los listados de'} ${listados}. `,
      `El portal pagina de 10 en 10 y se leyó la página ${pagina} de cada listado: el total es el del portal; ` +
        'pide pagina para recorrer el resto. ',
      o.texto?.trim() ? 'El texto se busca con el filtro del portal (combine). ' : '',
      o.anio ? 'El año se filtra en local sobre las filas descargadas. ' : '',
      descartados > 0 ? `${descartados} acto(s) de personal omitido(s). ` : '',
      fusionadas > 0 ? `${fusionadas} duplicado(s) fusionado(s). ` : '',
    ].join('').trim()
  },
})
