import { z } from 'zod'
import { paginaDe, type Dato, type Pagina, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import { palabrasDeNombre } from '../../../nucleo/parse/soql.ts'
import { colapsarEspacios, textoONada } from '../../../nucleo/parse/texto.ts'
import { formasDe } from '../nombre.ts'
import type { FiltroEmpresa } from '../tipos.ts'
import { consultar, PORTAL } from './api.ts'

export { SUPERSOC_INSOLVENCIA } from './procesos.ts'

// Lo rotula el front de SIIS: «*Cifras en Miles de Pesos Colombianos» (medido el 2026-12-24).
const UNIDAD = 'miles de COP'
const CORTES_POR_FICHA = 12

const texto = z.string().nullable()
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

const numero = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 })

const conAnterior = (nombre: string, actual: number | null, anterior: number | null): string =>
  `${nombre} ${actual === null ? 'no publicado' : numero.format(actual)}${anterior === null ? '' : ` (año anterior ${numero.format(anterior)})`}`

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
function procesosDe({ procesos }: Balance): ReadonlyArray<Dato> {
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

async function leer(id: string): Promise<Registro | undefined> {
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
      ...procesosDe(ultima),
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
  leer,
}
