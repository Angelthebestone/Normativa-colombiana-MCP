import { z } from 'zod'
import { paginaDe, type Dato, type Pagina, type Portal, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import { fechaBogota } from '../../../nucleo/fecha.ts'
import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { ArgumentoInvalidoError, exigir } from '../../../nucleo/parse/errores.ts'
import { jsonConForma } from '../../../nucleo/parse/json.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { escribirFilas, recortar, ventanaDe } from '../celdas.ts'
import { candidatasDe } from '../palabras.ts'
import type { ConsultaDatos, FiltroDatos } from '../tipos.ts'

const API = 'https://servapibi.xm.com.co'
const PORTAL = 'https://sinergox.xm.com.co/'
const QUE = 'XM (API de datos del mercado eléctrico)'
const DIA_MS = 86_400_000
const MAX_DESCRIPCION = 320
// Un día de todas las plantas pesa 270 KB; el sistema entero, 1 KB (medido el 2026-12-25).
const DIAS_CON_DESGLOSE = 7

const METRICA = z.object({ MetricId: z.string(), MetricName: z.string(), Entity: z.string(), MaxDays: z.number(), Type: z.string(), MetricUnits: z.string().nullish(), MetricDescription: z.string().nullish() })
type Metrica = z.output<typeof METRICA>

const lista = <F extends z.ZodTypeAny>(valores: F) => z.object({ Items: z.array(z.object({ ListEntities: z.array(z.object({ Values: valores })) })) })
const METRICAS = lista(METRICA)
const NOMBRES = lista(z.object({ Code: z.string(), Name: z.string() }))
const VALOR = z.union([z.string(), z.number()]).nullish()
const ENTIDAD = z.object({ Name: z.string().optional(), Value: VALOR, Values: z.record(VALOR).optional() })
const FILAS = z.object({ Items: z.array(z.object({ Date: z.string() }).catchall(z.unknown())) })

const RUTAS: Readonly<Record<string, string>> = { HourlyEntities: 'hourly', DailyEntities: 'daily', MonthlyEntities: 'monthly' }
/** El listado que traduce el código de cada entidad («TBST») a su nombre. */
const LISTADOS: Readonly<Record<string, string>> = { Recurso: 'ListadoRecursos', RecursoComb: 'ListadoRecursos', Agente: 'ListadoAgentes' }

const consultar = async (ruta: string, cuerpo: Readonly<Record<string, string>>): Promise<string> =>
  cuerpoOk(await pedir(`${API}/${ruta}`, { accept: 'application/json', cabeceras: { 'Content-Type': 'application/json' }, cuerpo: JSON.stringify(cuerpo), plazo: 60_000 }), QUE, `pedir ${cuerpo['MetricId']}`)

async function listado<F extends z.ZodTypeAny>(forma: ReturnType<typeof lista<F>>, MetricId: string): Promise<ReadonlyArray<z.output<F>>> {
  const { Items } = jsonConForma(forma, await consultar('lists', { MetricId }), QUE)
  return Items.flatMap((i) => i.ListEntities.map((e) => e.Values as z.output<F>))
}

const metricas = async (): Promise<ReadonlyArray<Metrica>> => (await listado(METRICAS, 'ListadoMetricas')).filter((m) => RUTAS[m.Type])

const registroDe = (m: Metrica, datos: ReadonlyArray<Dato> = []): Registro => ({
  id: `${m.MetricId}/${m.Entity}`,
  titulo: colapsarEspacios(m.MetricName),
  datos: [['Desglose', m.Entity], ['Unidad', m.MetricUnits?.trim() || undefined], ['Descripción', recortar(m.MetricDescription?.trim() || undefined, MAX_DESCRIPCION)], ...datos],
  enlace: PORTAL,
})

async function buscar(filtro: FiltroDatos, { desde, cuantos }: Tramo): Promise<Pagina> {
  const candidatas = candidatasDe(await metricas(), filtro, { nombre: (m) => m.MetricName, descripcion: (m) => m.MetricDescription })
  return paginaDe(candidatas.slice(desde), cuantos, (m) => registroDe(m))
}

const masDias = (fecha: string, dias: number): string => new Date(Date.parse(fecha) + dias * DIA_MS).toISOString().slice(0, 10)

/** El rango pedido o, sin fechas, los últimos días; XM rechaza más de `MaxDays`. */
function rangoDe({ MaxDays, Entity }: Metrica, { desde, hasta }: ConsultaDatos): { readonly StartDate: string; readonly EndDate: string } {
  const dias = desde || hasta || Entity === 'Sistema' ? MaxDays : DIAS_CON_DESGLOSE
  const hoy = fechaBogota()
  const fin = hasta ?? (desde && masDias(desde, dias - 1) < hoy ? masDias(desde, dias - 1) : hoy)
  const inicio = desde ?? masDias(fin, 1 - dias)
  exigir(Date.parse(fin) - Date.parse(inicio) < MaxDays * DIA_MS, `XM admite hasta ${MaxDays} días por consulta en esta métrica y pediste de ${inicio} a ${fin}: acorta el rango y repite para el resto.`)
  return { StartDate: inicio, EndDate: fin }
}

async function nombresDe(entidad: string): Promise<ReadonlyMap<string, string>> {
  const id = LISTADOS[entidad]
  return new Map(id ? (await listado(NOMBRES, id)).map((x) => [x.Code, x.Name.trim()]) : [])
}

type Fila = { readonly fecha: string; readonly entidad?: string; readonly valores: ReadonlyArray<readonly [string, unknown]> }

/** Las filas de una respuesta: una por fecha y entidad, con sus 24 horas o su valor. O(filas). */
function filasDe(cuerpo: string, m: Metrica): ReadonlyArray<Fila> {
  const forma = z.array(ENTIDAD)
  return jsonConForma(FILAS, cuerpo, QUE).Items.flatMap((item) =>
    jsonConForma(forma, JSON.stringify(item[m.Type] ?? null), `${QUE}, ${m.Type}`).map(({ Name, Value, Values }) => {
      const { code, ...horas } = Values ?? {}
      return { fecha: item.Date.slice(0, 10), entidad: Name ?? (typeof code === 'string' ? code : undefined), valores: Values ? Object.entries(horas).map(([h, v]) => [h.replace('Hour', 'h'), v] as const) : [['Valor', Value] as const] }
    }),
  )
}

async function leer(id: string, extra: ConsultaDatos): Promise<Registro | undefined> {
  if (extra.territorio) throw new ArgumentoInvalidoError('XM no publica columna territorial: no admite «territorio». Sus datos van por sistema, agente, planta, embalse o río; admite desde/hasta.')
  if (extra.palabras) throw new ArgumentoInvalidoError('XM no admite «palabras» junto con ref: busca la métrica por palabras sin ref y luego consulta su ref con desde/hasta.')
  const m = (await metricas()).find((x) => `${x.MetricId}/${x.Entity}` === id)
  if (!m) return undefined
  const rango = rangoDe(m, extra)
  const filas = filasDe(await consultar(RUTAS[m.Type]!, { MetricId: m.MetricId, Entity: m.Entity, ...rango }), m)
  const orden = extra.desde || extra.hasta ? filas : [...filas].sort((a, b) => b.fecha.localeCompare(a.fecha))
  const { vistas, nota } = ventanaDe(orden, extra.tramo)
  const nombres = vistas.length ? await nombresDe(m.Entity) : new Map<string, string>()
  const rotulo = (codigo: string): string => (nombres.has(codigo) ? `${nombres.get(codigo)} (${codigo})` : codigo)
  const datos = escribirFilas(vistas, extra.tramo, (f) => [['Fecha', f.fecha], ...(f.entidad && m.Entity !== 'Sistema' ? [[m.Entity, rotulo(f.entidad)] as const] : []), ...f.valores])
  return {
    ...registroDe(m, [['Filtros admitidos', `admite desde/hasta, hasta ${m.MaxDays} días por consulta; no admite territorio`], ...datos]),
    notas: [
      nota,
      `Rango consultado: ${rango.StartDate} a ${rango.EndDate}${extra.desde || extra.hasta ? '' : ', de lo más reciente a lo más antiguo'}. XM publica con días de retraso y corrige cifras después.`,
      ...(m.MetricUnits?.trim() === '%' ? ['XM escribe los porcentajes como fracción: 0.63 es 63 %.'] : []),
    ],
  }
}

export const XM: Portal<FiltroDatos, ConsultaDatos> = {
  descriptor: {
    clave: 'xm',
    dominio: 'datos',
    nombre: 'XM — mercado eléctrico',
    portal: PORTAL,
    cobertura: 'Métricas del Sistema Interconectado Nacional que publica XM, su operador: demanda, generación, precio de bolsa, contratos, restricciones, embalses, aportes de ríos y emisiones, por hora, día o mes.',
    limitaciones: 'Sin zonas no interconectadas ni datos por municipio. Hasta 31 días por consulta en las métricas horarias y diarias. No es la liquidación oficial de un agente.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: 'PrecBolsNaci/Sistema',
  esId: (id) => /^[A-Za-z0-9]{1,40}\/[A-Za-z0-9]{1,40}$/.test(id),
  buscar,
  leer,
}
