import { z } from 'zod'
import { formatearCifra, sinConsultarCedula, SOLO_POR_NIT, formasDe, type FiltroEmpresa } from '../identidad.ts'
import { tieneFormaDeSociedad } from '../../../nucleo/dominios/nit.ts'
import { type Dato, type Pagina, paginaDe, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { conForma, jsonConForma } from '../../../nucleo/parse/json.ts'
import { palabrasDeNombre } from '../../../nucleo/parse/soql.ts'
import { colapsarEspacios, textoONada } from '../../../nucleo/parse/texto.ts'

export const PORTAL = 'https://siis.ia.supersociedades.gov.co/'
// El buscador anónimo que usa el propio front de SIIS (medido el 2026-12-24).
const API = `${PORTAL}siis_backend/api/v1/qr`
const QUE = 'SIIS (Supersociedades)'

type Consulta<F extends z.ZodObject<z.ZodRawShape>> = { readonly indice: string; readonly campo: string; readonly forma: F; readonly cuerpo: Record<string, unknown>; readonly campos?: ReadonlyArray<string> }

/** El campo por el que se consulta se cuenta en la misma petición: si el índice lo renombra, un vacío no pasaría por «no está». */
export async function consultar<F extends z.ZodObject<z.ZodRawShape>>({ indice, campo, forma, cuerpo, campos }: Consulta<F>): Promise<ReadonlyArray<z.output<F>>> {
  const canario = { campo: { global: {}, aggs: { n: { filter: { exists: { field: campo } } } } } }
  // `campos` acota lo que viaja cuando el índice trae subcampos que no se leen.
  const _source = campos ?? Object.keys(forma.shape)
  const r = await pedir(`${API}/${indice}/_search`, { accept: 'application/json', cuerpo: JSON.stringify({ ...cuerpo, _source, aggs: canario }) })
  if (r.status === 400 || r.status === 404) throw new CanarioError(`${QUE}: el índice ${indice} rechazó la consulta (HTTP ${r.status})`)
  const respuesta = z.object({
    hits: z.object({ hits: z.array(z.object({ _source: z.unknown() })) }),
    aggregations: z.object({ campo: z.object({ n: z.object({ doc_count: z.number() }) }) }),
  })
  const { hits, aggregations } = jsonConForma(respuesta, cuerpoOk(r, QUE, 'consultar'), QUE)
  if (!aggregations.campo.n.doc_count) throw new CanarioError(`${QUE}: ningún documento de ${indice} trae ya "${campo}"`)
  return hits.hits.map((h) => conForma(forma, h._source, `${QUE}, índice ${indice}:`) as z.output<F>)
}

const INDICE = 'siis_procesos'
// Un documento por corte y tipo de estado: una sociedad antigua tiene unas decenas (medido el 2026-12-25).
const DOCUMENTOS = 100

const texto = z.string().nullable()
const PROCESO = z.object({ nombre: z.string(), etapa_proceso: texto, fecha_admision: texto, fecha_cierre: texto, origen_proceso: texto })
const DOCUMENTO = z.object({ infoEmpresa: z.object({ nombreEmpresa: z.string(), corte: z.string() }), procesos: z.array(PROCESO) })
// `procesos` va entero: al pedir sus subcampos, Elasticsearch omite la lista vacía y no se distinguiría de un campo renombrado.
const CAMPOS = ['infoEmpresa.nombreEmpresa', 'infoEmpresa.corte', 'procesos']

type Documento = z.infer<typeof DOCUMENTO>

const linea = (p: z.infer<typeof PROCESO>, corte: string): string =>
  [p.nombre, `etapa ${p.etapa_proceso?.trim() || 'no publicada'}`, `admitido ${p.fecha_admision?.trim() || 'sin fecha'}`, p.fecha_cierre ? `cerrado ${p.fecha_cierre}` : 'sin fecha de cierre publicada', p.origen_proceso, `según el corte ${corte}`]
    .filter(Boolean)
    .join(' · ')

/** Cada proceso una vez, como lo dice el corte más reciente que lo trae; O(documentos × procesos). */
function procesosDe(documentos: ReadonlyArray<Documento>): ReadonlyArray<string> {
  const vistos = new Map<string, string>()
  for (const d of [...documentos].sort((a, b) => b.infoEmpresa.corte.localeCompare(a.infoEmpresa.corte))) {
    for (const p of d.procesos) {
      const clave = `${p.nombre} ${p.fecha_admision}`
      if (!vistos.has(clave)) vistos.set(clave, linea(p, d.infoEmpresa.corte))
    }
  }
  return [...vistos.values()]
}

async function leer(id: string): Promise<Registro | undefined> {
  if (!tieneFormaDeSociedad(id)) return sinConsultarCedula(id, PORTAL)
  const documentos = await consultar({ indice: INDICE, campo: 'infoEmpresa.NIT.keyword', forma: DOCUMENTO, campos: CAMPOS, cuerpo: { size: DOCUMENTOS, query: { term: { 'infoEmpresa.NIT.keyword': id } } } })
  if (!documentos.length) return undefined
  const procesos = procesosDe(documentos)
  const ultimo = documentos.map((d) => d.infoEmpresa.corte).sort().at(-1)!
  const detalle = procesos.length ? `\n${procesos.join('\n')}` : `SIIS no lista procesos en los cortes publicados (hasta ${ultimo}); eso no prueba que no los haya.`
  return { id, titulo: colapsarEspacios(documentos.find((d) => d.infoEmpresa.corte === ultimo)!.infoEmpresa.nombreEmpresa), datos: [['Procesos de insolvencia que publica Supersociedades', detalle]], enlace: PORTAL }
}

export const SUPERSOC_INSOLVENCIA: Portal<FiltroEmpresa> = {
  descriptor: {
    clave: 'supersoc_insolvencia',
    dominio: 'empresa',
    nombre: 'Supersociedades — procesos de insolvencia (SIIS)',
    portal: PORTAL,
    cobertura: 'Reorganizaciones, liquidaciones y demás procesos que SIIS asocia a las sociedades que reportan estados financieros: etapa, admisión, cierre y origen.',
    limitaciones: 'Es lo que SIIS copia junto a cada corte, no el estado actual del expediente ni sus autos: la Baranda Virtual exige un token Turnstile en X-Turnstile-Token y sin él la consulta responde 400 (medido el 2026-12-30). Solo por NIT de sociedad que reporte.',
    capacidades: ['ficha'],
  },
  ejemploId: '900666117',
  esId: tieneFormaDeSociedad,
  noAplica: () => `Supersociedades — insolvencia ${SOLO_POR_NIT}`,
  buscar: async (): Promise<Pagina> => ({ registros: [], hayMas: false }),
  leer,
}

// Lo rotula el front de SIIS: «*Cifras en Miles de Pesos Colombianos» (medido el 2026-12-24).
const UNIDAD = 'miles de COP'
const CORTES_POR_FICHA = 12
const cifra = z.number().nullable()

const IDENTIDAD = z.object({ NIT: z.string(), nombreEmpresa: z.string(), fechaCorte: z.string(), estado: texto, ciudad: texto, departamento: texto })

const BALANCE = IDENTIDAD.extend({
  infoEmpresa: z.object({ puntoEntrada: z.string() }),
  fechaEstado: texto.optional(),
  fechaConstitucion: texto.optional(),
  sector: texto.optional(),
  actividadesEconomicas: z.array(z.string()).nullish(),
  procesos: z.object({ activos: cifra, cerrados: cifra }).nullish(),
  situacionFinanciera: z.object({ activo: cifra, activoAnterior: cifra, pasivo: cifra, pasivoAnterior: cifra, patrimonio: cifra, patrimonioAnterior: cifra }),
  resultadoIntegral: z.object({ ingreso: cifra, ingresoAnterior: cifra, gananciaPerdida: cifra, gananciaPerdidaAnterior: cifra }),
})

type Identidad = z.infer<typeof IDENTIDAD>
type Balance = z.infer<typeof BALANCE>

// SIIS envía «SOPO-CUNDINAMARCA» junto con «CUNDINAMARCA», y repite «BOGOTA D.C.» en ambos campos.
function domicilioDe({ ciudad, departamento }: Identidad): string | undefined {
  const [c, d] = [textoONada(ciudad), textoONada(departamento)]
  if (!c) return d
  if (!d || c.toUpperCase() === d.toUpperCase()) return c
  const sufijo = `-${d}`
  const municipio = c.toUpperCase().endsWith(sufijo.toUpperCase()) ? c.slice(0, -sufijo.length) : c
  return `${municipio}, ${d}`
}

const datosDe = (f: Identidad): ReadonlyArray<Dato> => [
  ['NIT', f.NIT],
  ['Domicilio', domicilioDe(f)],
  ['Estado ante Supersociedades', f.estado || undefined],
]

const registroBreve = (f: Identidad): Registro => ({ id: f.NIT, titulo: colapsarEspacios(f.nombreEmpresa), datos: [...datosDe(f), ['Último corte reportado', f.fechaCorte]], enlace: PORTAL })


const conAnterior = (nombre: string, actual: number | null, anterior: number | null): string =>
  `${nombre} ${actual === null ? 'no publicado' : formatearCifra(actual)}${anterior === null ? '' : ` (año anterior ${formatearCifra(anterior)})`}`

function cifrasDe({ fechaCorte, infoEmpresa, situacionFinanciera: s, resultadoIntegral: r }: Balance): Dato {
  const valores = [
    conAnterior('activo', s.activo, s.activoAnterior),
    conAnterior('pasivo', s.pasivo, s.pasivoAnterior),
    conAnterior('patrimonio', s.patrimonio, s.patrimonioAnterior),
    conAnterior('ingresos', r.ingreso, r.ingresoAnterior),
    conAnterior('ganancia (pérdida)', r.gananciaPerdida, r.gananciaPerdidaAnterior),
  ]
  return [`Cifras al ${fechaCorte}, ${infoEmpresa.puntoEntrada} (${UNIDAD})`, valores.join('; ')]
}

// Un cero no se publica como «sin procesos»: SIIS no dice si el cero es ausencia de procesos o de dato.
function procesosDeSiis({ procesos }: Balance): ReadonlyArray<Dato> {
  if (!procesos?.activos && !procesos?.cerrados) return []
  return [['Procesos en Supersociedades al corte', `activos ${procesos.activos ?? 'no publicado'}, cerrados ${procesos.cerrados ?? 'no publicado'}`]]
}

async function buscar({ nombre }: FiltroEmpresa, { desde, cuantos }: Tramo): Promise<Pagina> {
  const filas = await consultar({
    indice: 'siis_empresas',
    campo: 'nombreEmpresa',
    forma: IDENTIDAD,
    cuerpo: {
      from: desde,
      size: cuantos + 1,
      // `match` no interpreta sintaxis y es sensible a tildes y ñ (medido el 2026-12-24: COMPANIA 76 vs COMPAÑIA 3.239 vs COMPAÑÍA 286; ENERGIA 321 vs ENERGÍA 10).
      query: {
        bool: {
          must: palabrasDeNombre(nombre).map((p) => ({
            bool: { should: formasDe(p).map((v) => ({ match: { nombreEmpresa: v } })), minimum_should_match: 1 },
          })),
        },
      },
      collapse: { field: 'NIT.keyword' },
      sort: [{ fechaCorte: 'desc' }, '_score', { 'NIT.keyword': 'asc' }],
    },
  })
  return paginaDe(filas, cuantos, registroBreve)
}

async function leerSiis(id: string): Promise<Registro | undefined> {
  const filas = await consultar({
    indice: 'siis_financieros',
    campo: 'NIT.keyword',
    forma: BALANCE,
    cuerpo: { size: CORTES_POR_FICHA, query: { term: { 'NIT.keyword': id } }, sort: [{ fechaCorte: 'desc' }, { 'infoEmpresa.puntoEntrada.keyword': 'asc' }] },
  })
  const [ultima] = filas
  if (!ultima) return undefined
  const delCorte = filas.filter((f) => f.fechaCorte === ultima.fechaCorte)
  return {
    id,
    titulo: colapsarEspacios(ultima.nombreEmpresa),
    enlace: PORTAL,
    datos: [
      ['Razón social', colapsarEspacios(ultima.nombreEmpresa)],
      ...datosDe(ultima),
      ['Estado desde', ultima.fechaEstado ?? undefined],
      ['Fecha de constitución', ultima.fechaConstitucion ?? undefined],
      ['Sector', ultima.sector ?? undefined],
      ['Actividad económica', ultima.actividadesEconomicas?.filter(Boolean).join('; ') || undefined],
      ...delCorte.map(cifrasDe),
      ...procesosDeSiis(ultima),
    ],
  }
}

export const SIIS: Portal<FiltroEmpresa> = {
  descriptor: {
    clave: 'siis',
    dominio: 'empresa',
    nombre: 'SIIS (Superintendencia de Sociedades)',
    portal: PORTAL,
    cobertura: 'Sociedades que reportan estados financieros a Supersociedades: identidad, domicilio, estado ante la entidad y cifras del último corte reportado, en miles de pesos.',
    limitaciones: 'No trae a quien no reporta (bancos, emisores vigilados por Superfinanciera, personas naturales) ni representantes o socios. La búsqueda casa palabras completas. Sin procesos listados no quiere decir que no los haya.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '860005224',
  esId: (id) => /^\d{6,15}$/.test(id),
  buscar,
  leer: leerSiis,
}
