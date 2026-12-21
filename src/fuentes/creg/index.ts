import { anioBogota } from '../../nucleo/fecha.ts'
import { leerDocumentoAvance } from '../../nucleo/documento/lectura.ts'
import { pedirOk } from '../../nucleo/http/index.ts'
import type { ConsultaNorma, Hallazgo } from '../../nucleo/norma/consulta.ts'
import { refDe, type Busqueda, type FuenteNorma, type Lectura } from '../../nucleo/norma/fuente.ts'
import { esDeLaConsulta, normalizarNumero, tipoCompatible } from '../../nucleo/norma/identidad.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar } from '../../nucleo/parse/limpieza.ts'
import { colapsarEspacios, paraComparar } from '../../nucleo/parse/texto.ts'

const BASE = 'https://gestornormativo.creg.gov.co/gestor/entorno/'
const COBERTURA = 'La CREG solo publica aquí resoluciones, por año (desde 1994); no busca dentro del articulado.'
const COMPILACIONES = {
  vigentes: { archivo: 'no_derogadas', estado: 'No derogada expresamente ni anulada, según la compilación cronológica de la CREG' },
  derogadas: { archivo: 'derogadas', estado: 'Derogada o anulada, según la compilación cronológica de la CREG' },
} as const

type Compilacion = keyof typeof COMPILACIONES

const conCeros = (numero: string): string => numero.replace(/^(\d+)-(\d{1,2})$/, (_, p: string, n: string) => `${p}-${n.padStart(3, '0')}`)

class SinCompilacionError extends Error {}

async function listar(compilacion: Compilacion, c: ConsultaNorma): Promise<Hallazgo[]> {
  const { archivo, estado } = COMPILACIONES[compilacion]
  const anio = c.anio && c.anio !== String(anioBogota()) ? `_${c.anio}` : ''
  const url = `${BASE}resoluciones_por_orden_cronologico_${archivo}${anio}.html`
  const sinCompilacion = new SinCompilacionError(`La CREG no publica la compilación "${compilacion}" para el año ${c.anio}. Cubre desde 1994 hasta hoy.`)
  const { cuerpo } = await pedirOk('El gestor normativo de la CREG', url, { plazo: 60_000, rechazo: (s) => (s === 404 ? sinCompilacion : undefined) })
  const enlaces = cargar(cuerpo).find('a[href*="docs/resolucion_creg_"]')
  if (!enlaces.length) throw new CanarioError(`la compilación "${compilacion}" de la CREG no trae enlaces a resoluciones`)
  const aguja = c.numero ? '' : paraComparar(c.palabras ?? '')
  const porRuta = new Map<string, Hallazgo>()
  enlaces.cada((a) => {
    const ruta = a.attr('href') ?? ''
    if (porRuta.has(ruta)) return
    const [, crudo = '', anioDeRuta = ''] = /resolucion_creg_([\d_-]+)_(\d{4})\.htm/i.exec(ruta) ?? []
    const numero = normalizarNumero(crudo)
    const resumen = (colapsarEspacios(a.parent().text()) || colapsarEspacios(a.text()))
      .replace(/^(?:menu_book|local_library|early_on|vertical_align_top)\s*/i, '')
      .replace(/^Resoluci[óo]n\s+[\d_-]+\s+de\s+\d{4}\s*(?:CREG)?\s*/i, '')
      .replace(/\s*Consultar$/, '')
      .slice(0, 600)
    if (!paraComparar(`${crudo.replace(/_/g, '-')} ${anioDeRuta} ${resumen}`).includes(aguja)) return
    porRuta.set(ruta, {
      ref: { fuente: 'creg', ruta },
      titulo: numero ? `Resolución CREG ${conCeros(numero)} de ${anioDeRuta}` : ruta,
      resumen,
      url: new URL(ruta, BASE).toString(),
      estado,
      identidad: numero ? { tipo: 'resolucion', numero, anio: anioDeRuta } : undefined,
    })
  })
  return [...porRuta.values()].filter((h) => esDeLaConsulta(h, c))
}

const derogadas = (c: ConsultaNorma): Promise<Hallazgo[]> =>
  listar('derogadas', c).catch((e: unknown) => {
    if (e instanceof SinCompilacionError) return []
    throw e
  })

async function buscar(c: ConsultaNorma): Promise<Busqueda> {
  if (c.tipo && !tipoCompatible('resolucion', c.tipo)) return { hallazgos: [], cobertura: COBERTURA }
  const vigentes = await listar('vigentes', c)
  const notas = [
    c.anio ? '' : `Sin año, la CREG solo se consultó para ${anioBogota()}: indica anio.`,
    vigentes.length && !c.numero ? 'Hay resoluciones vigentes: no se consultaron las derogadas de esa búsqueda.' : '',
  ].filter(Boolean)
  return { hallazgos: vigentes.length ? vigentes : await derogadas(c), cobertura: COBERTURA, nota: notas.join(' ') || undefined }
}

async function leer(ruta: string): Promise<Lectura> {
  const m = /^docs\/resolucion_creg_(?:([\d_-]+[a-z]?)_(\d{4})|[\w.-]+)\.htm$/i.exec(ruta)
  if (!m) throw new Error(`Ruta de resolución CREG inválida: ${ruta}. Debe ser como "docs/resolucion_creg_101-104_2026.htm".`)
  const url = new URL(ruta, BASE).toString()
  const { cuerpo } = await pedirOk('La CREG', url, { plazo: 60_000 })
  const doc = await leerDocumentoAvance(url, cuerpo)
  if (!doc) throw new CanarioError(`la resolución CREG ${ruta} no trae .panel-fondo-documento`)
  return { ...doc, titulo: m[1] ? `Resolución CREG ${normalizarNumero(m[1])} de ${m[2]}` : ruta, url }
}

export const CREG: FuenteNorma = { clave: 'creg', nombre: 'Gestor Normativo de la CREG', buscar, leer: (ref) => leer(refDe(ref, 'creg').ruta) }
