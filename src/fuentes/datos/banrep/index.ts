import { z } from 'zod'
import type { Dato, Pagina, Portal, Registro, Tramo } from '../../../nucleo/dominios/portal.ts'
import { fechaBogota } from '../../../nucleo/fecha.ts'
import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../../nucleo/parse/errores.ts'
import { jsonConForma, TEXTO_OPCIONAL, CIFRA_OPCIONAL } from '../../../nucleo/parse/json.ts'
import { colapsarEspacios, textoONada } from '../../../nucleo/parse/texto.ts'
import { escribirFilas, recortar, sinEtiquetas, ventanaDe } from '../celdas.ts'
import { casaCon, type ConsultaDatos, type FiltroDatos } from '../filtros.ts'

const API = 'https://suameca.banrep.gov.co/estadisticas-economicas-back/rest/estadisticaEconomicaRestService'
const PORTAL = 'https://suameca.banrep.gov.co/estadisticas-economicas/'
const QUE = 'Banco de la República (SUAMECA)'
const MAX_NOTAS = 320
// SUAMECA responde HTTP 406 si Accept es solo application/json (medido el 2026-12-26).
const OPCIONES = { accept: 'application/json, text/plain, */*', plazo: 30_000 }

const PUNTO = z.tuple([z.number(), CIFRA_OPCIONAL])
const SERIE = z.object({
  id: z.number(),
  nombre: z.string(),
  categoria: TEXTO_OPCIONAL,
  subcategoria: TEXTO_OPCIONAL,
  unidad: TEXTO_OPCIONAL,
  descripcionPeriodicidad: TEXTO_OPCIONAL,
  fuente: TEXTO_OPCIONAL,
  fechaInicial: TEXTO_OPCIONAL,
  fechaFinal: TEXTO_OPCIONAL,
  fechaUltimoCargue: TEXTO_OPCIONAL,
  notas: TEXTO_OPCIONAL,
  fecha: TEXTO_OPCIONAL,
  valor: CIFRA_OPCIONAL,
  data: z.array(PUNTO).optional(),
})
type Serie = z.output<typeof SERIE>

type NodoCatalogo = { readonly nombre: string; readonly enlace_pagina_externa?: string | null; readonly menuHijos?: ReadonlyArray<NodoCatalogo> | null }
const NODO_CATALOGO: z.ZodType<NodoCatalogo> = z.lazy(() =>
  z.object({ nombre: z.string(), enlace_pagina_externa: TEXTO_OPCIONAL, menuHijos: z.array(NODO_CATALOGO).nullish() }),
)

type Entrada = { readonly id: string; readonly ruta: string }

function aplanar(nodos: ReadonlyArray<NodoCatalogo>, ruta = ''): ReadonlyArray<Entrada> {
  return nodos.flatMap((n) => {
    const aqui = ruta ? `${ruta} > ${n.nombre.trim()}` : n.nombre.trim()
    const ext = (n.enlace_pagina_externa ?? '').trim()
    const propias = /^[\d,\s]+$/.test(ext) ? ext.split(',').map((id) => id.trim()).filter(Boolean).map((id) => ({ id, ruta: aqui })) : []
    return [...propias, ...(n.menuHijos?.length ? aplanar(n.menuHijos, aqui) : [])]
  })
}

async function catalogo(): Promise<ReadonlyArray<Entrada>> {
  const r = await pedir(`${API}/consultaMenuXopcion?opcion=CATALOGO_DATOS`, OPCIONES)
  const nodos = jsonConForma(z.array(NODO_CATALOGO), cuerpoOk(r, QUE, 'pedir el catálogo'), QUE)
  const entradas = aplanar(nodos)
  if (!entradas.length) throw new CanarioError(`${QUE}: CATALOGO_DATOS llegó vacío`)
  const unicas = new Map<string, string>()
  for (const { id, ruta } of entradas) if (!unicas.has(id)) unicas.set(id, ruta)
  return [...unicas.entries()].map(([id, ruta]) => ({ id, ruta }))
}

async function pedirSerie(id: string, conDatos: boolean): Promise<Serie | undefined> {
  const ruta = conDatos ? 'consultaInformacionSerie' : 'consultaInformacionBasicaSerie'
  const r = await pedir(`${API}/${ruta}?idSerie=${id}`, OPCIONES)
  const lista = jsonConForma(z.array(SERIE), cuerpoOk(r, QUE, `pedir la serie ${id}`), QUE)
  return lista[0]
}

const registroDe = (s: Serie, filas: ReadonlyArray<Dato> = []): Registro => ({
  id: String(s.id),
  titulo: s.nombre.trim(),
  datos: [
    ['Categoría', textoONada(s.categoria)],
    ['Fuente del dato', textoONada(s.fuente)],
    ['Unidad', textoONada(s.unidad)],
    ['Periodicidad', textoONada(s.descripcionPeriodicidad)],
    ['Cobertura', s.fechaInicial && s.fechaFinal ? `${colapsarEspacios(s.fechaInicial)} a ${colapsarEspacios(s.fechaFinal)}` : undefined],
    ['Actualización', textoONada(s.fechaUltimoCargue)],
    ...(!filas.length
      ? [
          ['Último dato', s.fecha ? `${s.fecha}: ${s.valor ?? 'no publicado'}` : undefined] as const,
          ['Notas', recortar(sinEtiquetas(s.notas), MAX_NOTAS)] as const,
        ]
      : []),
    ...filas,
  ],
  enlace: PORTAL,
})

async function buscar(filtro: FiltroDatos, { desde, cuantos }: Tramo): Promise<Pagina> {
  const casa = casaCon(filtro)
  const candidatas = (await catalogo()).filter((e) => casa(`${e.id} ${e.ruta}`))
  const vistas = candidatas.slice(desde, desde + cuantos)
  const series: Registro[] = []
  for (const { id } of vistas) {
    const s = await pedirSerie(id, false)
    if (s) series.push(registroDe(s))
  }
  return { registros: series, hayMas: candidatas.length > desde + cuantos }
}

async function leer(id: string, { desde, hasta, territorio, palabras, tramo }: ConsultaDatos): Promise<Registro | undefined> {
  if (territorio) throw new ArgumentoInvalidoError('El Banco de la República (SUAMECA) publica series nacionales o por indicador: no admite «territorio». Admite desde/hasta.')
  if (palabras) throw new ArgumentoInvalidoError('El Banco de la República (SUAMECA) no admite «palabras» junto con ref: busca la serie sin ref y luego consulta su ref con desde/hasta.')
  const s = await pedirSerie(id, true)
  if (!s) return undefined
  const puntos = (s.data ?? [])
    .map(([ms, valor]) => ({ fecha: fechaBogota(new Date(ms)), valor }))
    .filter((p) => (!desde || p.fecha >= desde) && (!hasta || p.fecha <= hasta))
    .sort((a, b) => (desde || hasta ? a.fecha.localeCompare(b.fecha) : b.fecha.localeCompare(a.fecha)))
  const { vistas, nota } = ventanaDe(puntos, tramo)
  const filas = escribirFilas(vistas, tramo, (p) => [['Fecha', p.fecha], ['Valor', p.valor]])
  return {
    ...registroDe(s, [['Filtros admitidos', 'admite desde/hasta (AAAA-MM-DD); no admite territorio ni palabras'], ...filas]),
    notas: [
      nota,
      `Rango: ${desde ?? 'inicio'} a ${hasta ?? 'último dato'}${desde || hasta ? '' : ', de lo más reciente a lo más antiguo'}.`,
    ],
  }
}

export const BANREP: Portal<FiltroDatos, ConsultaDatos> = {
  descriptor: {
    clave: 'banrep',
    dominio: 'datos',
    nombre: 'Banco de la República (SUAMECA)',
    portal: PORTAL,
    cobertura: '254 series estadísticas del catálogo SUAMECA: inflación, IPC, IPP, UVR, TRM, IBR, DTF, TIB, reservas internacionales, balanza de pagos, actividad económica, mercado laboral y sector público (medido el 2026-12-26).',
    limitaciones: 'Solo las series del catálogo de datos (sin SDMX de totoro, en mantenimiento, ni el repositorio institucional repositorio.banrep.gov.co, que redirige a captcha Radware; medido el 2026-12-30). Las publicaciones del Banco se consultan en banrep_publicaciones. Sin desglose territorial.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '1',
  unaPeticionPorFila: true,
  esId: (id) => /^\d{1,7}$/.test(id),
  buscar,
  leer,
}
