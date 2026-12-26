import { z } from 'zod'
import type { Pagina, Portal, Registro } from '../../../nucleo/dominios/portal.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { tieneFormaDeSociedad } from '../../../nucleo/dominios/nit.ts'
import { sinConsultarCedula, SOLO_POR_NIT } from '../identidad.ts'
import type { FiltroEmpresa } from '../tipos.ts'
import { consultar, PORTAL } from './api.ts'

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
  [p.nombre, `etapa ${p.etapa_proceso ?? 'no publicada'}`, `admitido ${p.fecha_admision ?? 'sin fecha'}`, p.fecha_cierre ? `cerrado ${p.fecha_cierre}` : 'sin fecha de cierre publicada', p.origen_proceso, `según el corte ${corte}`]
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
    limitaciones: 'Es lo que SIIS copia junto a cada corte, no el estado actual del expediente ni sus autos (la Baranda Virtual exige captcha). Solo por NIT de sociedad que reporte.',
    capacidades: ['ficha'],
  },
  ejemploId: '900666117',
  esId: tieneFormaDeSociedad,
  noAplica: () => `Supersociedades — insolvencia ${SOLO_POR_NIT}`,
  buscar: async (): Promise<Pagina> => ({ registros: [], hayMas: false }),
  leer,
}
