import { CanarioError } from '../../../nucleo/parse/errores.ts'
import type { DocumentoAvance } from '../../../nucleo/parse/avance_juridico.ts'
import { leerDocumentoAvance } from '../documentos/avance.ts'
import { cargar } from '../../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, paraComparar } from '../../../nucleo/parse/texto.ts'
import { pedir } from '../../../nucleo/http/index.ts'
import { anioBogota } from '../../../nucleo/fecha.ts'

const BASE = 'https://gestornormativo.creg.gov.co/gestor/entorno/'

const COMPILACIONES = {
  vigentes: 'resoluciones_por_orden_cronologico_no_derogadas.html',
  derogadas: 'resoluciones_por_orden_cronologico_derogadas.html',
  todas: 'resoluciones_por_orden_cronologico.html',
} as const
export type Compilacion = keyof typeof COMPILACIONES

export class SinCompilacionError extends Error {}

export type ResolucionCreg = {
  numero: string
  anio: string
  epigrafe: string
  estadoSegunCompilacion: string
  ruta: string
  url: string
}

const ROTULO: Record<Compilacion, string> = {
  vigentes: 'No derogada expresamente ni anulada, según la compilación cronológica de la CREG',
  derogadas: 'Derogada o anulada, según la compilación cronológica de la CREG',
  todas: 'La compilación consultada no distingue el estado',
}

// Sin sufijo de año la página trae solo el año en curso (20 resoluciones vs 118 de 2025).
const paginaDe = (compilacion: Compilacion, anio?: string): string => {
  const base = COMPILACIONES[compilacion]
  return anio && anio !== String(anioBogota()) ? base.replace(/\.html$/, `_${anio}.html`) : base
}

export async function buscar(
  compilacion: Compilacion,
  filtro?: string,
  limite = 20,
  anio?: string,
): Promise<{ total: number; items: ResolucionCreg[]; pagina: string }> {
  const pagina = paginaDe(compilacion, anio)
  const r = await pedir(`${BASE}${pagina}`, 60_000)
  if (r.status === 404) {
    throw new SinCompilacionError(
      `La CREG no publica la compilación "${compilacion}" para el año ${anio}. Cubre desde 1994 hasta hoy.`,
    )
  }
  if (r.status !== 200) throw new Error(`El gestor normativo de la CREG respondió ${r.status}.`)

  const $ = cargar(r.cuerpo)
  const enlaces = $('a[href*="docs/resolucion_creg_"]')
  if (!enlaces.length) {
    throw new CanarioError(`la compilación "${compilacion}" de la CREG no trae enlaces a resoluciones`)
  }

  const vistos = new Set<string>()
  const todas: ResolucionCreg[] = []
  enlaces.each((_, a) => {
    const $a = $(a)
    const ruta = $a.attr('href') ?? ''
    if (!ruta || vistos.has(ruta)) return
    vistos.add(ruta)
    const m = ruta.match(/resolucion_creg_([\d_-]+)_(\d{4})\.htm/i)
    const cerca = colapsarEspacios($a.parent().text()) || colapsarEspacios($a.text())
    todas.push({
      numero: (m?.[1] ?? '').replace(/_/g, '-'),
      anio: m?.[2] ?? '',
      // Quita el nombre del icono Material Symbols que el HTML mete como texto.
      epigrafe: cerca
        .replace(/^(?:menu_book|local_library|early_on|vertical_align_top)\s*/i, '')
        .replace(/^Resoluci[óo]n\s+[\d_-]+\s+de\s+\d{4}\s*(?:CREG)?\s*/i, '')
        .replace(/\s*Consultar$/, '')
        .slice(0, 600),
      estadoSegunCompilacion: ROTULO[compilacion],
      ruta,
      url: new URL(ruta, BASE).toString(),
    })
  })

  const q = filtro ? paraComparar(filtro) : ''
  const items = q ? todas.filter((x) => paraComparar(`${x.numero} ${x.anio} ${x.epigrafe}`).includes(q)) : todas
  return { total: items.length, items: items.slice(0, limite), pagina }
}

export async function obtenerTexto(ruta: string): Promise<DocumentoAvance & { url: string }> {
  const limpia = ruta.replace(/^.*?(docs\/)/, '$1').replace(/[^\w./-]/g, '')
  if (!/^docs\/resolucion_creg_[\w.-]+\.htm$/i.test(limpia)) {
    throw new Error(`Ruta de resolución CREG inválida: ${ruta}. Debe ser como "docs/resolucion_creg_101-104_2026.htm".`)
  }
  const url = new URL(limpia, BASE).toString()
  const r = await pedir(url, 60_000)
  if (r.status !== 200) throw new Error(`La CREG respondió ${r.status} para ${limpia}.`)
  const doc = await leerDocumentoAvance(url, r.cuerpo)
  if (doc === null) throw new CanarioError(`la resolución CREG ${limpia} no trae .panel-fondo-documento`)
  return { ...doc, url }
}
