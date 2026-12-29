import { gunzipSync } from 'node:zlib'
import { fechaBogota } from '../../../nucleo/fecha.ts'
import type { Dato } from '../../../nucleo/dominios/portal.ts'
import { porCodigoNacional } from '../indice.ts'
import { hallado, type Hallado, type Inexistente, type Linea, noCubierto, type Pedido, type PortalMercado, type Respuesta } from '../tipos.ts'
import { reglamentoDeSanciones, URL_REGLAMENTO } from './sanciones.ts'
import { ORIGEN, TABLA_GZ } from './tabla.ts'

const PORTAL = 'https://gss.mof.gov.cn/gzdt/zhengcefabu/'
const AJUSTE = 'https://gss.mof.gov.cn/gzdt/zhengcefabu/202612/t20261228_4007457.htm'
const GACC_280 = 'http://english.customs.gov.cn/Statics/0a00d5f3-9942-45e9-b960-a559517d0d1b.html'
const AUTORIDAD_IMPUESTOS = 'https://gss.mof.gov.cn/'

type Fila = { readonly c: string; readonly nmf: string; readonly provisional: string; readonly general: string; readonly d: string; readonly notas: ReadonlyArray<string> }
type Ex = { readonly c: string; readonly tasa: string; readonly provisional: boolean; readonly d: string; readonly notas: ReadonlyArray<string> }
type Tabla = { readonly filas: ReadonlyArray<Fila>; readonly ex: ReadonlyArray<Ex>; readonly partidas: ReadonlyMap<string, string> }

let leida: Tabla | undefined

const notasDe = (campo: string): ReadonlyArray<string> => campo.split('¶').filter(Boolean)

// La tabla viaja comprimida: se abre y separa la primera vez que se consulta.
function tabla(): Tabla {
  if (leida) return leida
  const filas: Fila[] = []
  const ex: Ex[] = []
  const partidas = new Map<string, string>()
  for (const linea of gunzipSync(Buffer.from(TABLA_GZ, 'base64')).toString('utf8').split('\n')) {
    const [a = '', b = '', c = '', d = '', e = '', f = ''] = linea.split('\t')
    if (a === 'P') partidas.set(b, c)
    else if (a === 'E') ex.push({ c: b, tasa: c, provisional: d === 'p', d: e, notas: notasDe(f) })
    else filas.push({ c: a, nmf: b, provisional: c, general: d, d: e, notas: notasDe(f) })
  }
  return (leida = { filas, ex, partidas })
}

const notaDeAnio = (): string => {
  const actual = Number(fechaBogota().slice(0, 4))
  if (ORIGEN.anio === actual) return `Arancel ${ORIGEN.anio}.`
  const cuando = ORIGEN.anio > actual ? `todavía no rige: hoy es ${actual}` : `ya no es el del año en curso (${actual})`
  return `Atención: la tabla es del arancel ${ORIGEN.anio}; ${cuando}. No la presentes como la tasa actual.`
}

type Lineas = { readonly filas: ReadonlyArray<Fila>; readonly aviso: ReadonlyArray<string> }

function lineasDe(codigo: string): Lineas | Inexistente | Hallado {
  const halladas = porCodigoNacional(tabla().filas, codigo)
  if (halladas.filas.length) return halladas
  const capitulo = codigo.slice(0, 2)
  if (ORIGEN.capitulosSinTexto.includes(capitulo)) return noCubierto(`El capítulo ${capitulo} no viene como texto en el PDF oficial y no está en la tabla: léelo en el PDF.`, ORIGEN.pdf)
  return { tipo: 'codigo_inexistente', detalle: `El arancel ${ORIGEN.anio} del MOF no tiene líneas que empiecen por ${codigo}.`, enlace: ORIGEN.enlace }
}

const sinGuiones = (texto: string): string => texto.replace(/^-+/, '').replace(/[：:]$/, '')

const descripcion = (f: Fila): string => [...new Set([tabla().partidas.get(f.c.slice(0, 4)) ?? '', f.d].map(sinGuiones).filter(Boolean))].join(' › ')

// «40①» es un porcentaje con nota y «①» una tasa que solo dice la nota; lo específico («元») va como está.
function tasa(t: string): string {
  const partes = /^(\d+(?:\.\d+)?)?([①-⑳])?$/.exec(t)
  if (!partes) return t
  return [partes[1] && `${partes[1]} %`, partes[2] && `(ver nota ${partes[2]})`].filter(Boolean).join(' ')
}

const datosDeNotas = (notas: ReadonlyArray<string>): ReadonlyArray<Dato> => notas.map((n) => [`Nota ${n.slice(0, 1)} (texto literal del arancel)`, n.slice(2)])

const datoDeEx = (e: Ex): ReadonlyArray<Dato> => [
  ['Línea «ex» (solo la mercancía que nombra)', `${e.provisional ? '暂定税率 (provisional)' : '最惠国税率 (NMF)'} ${tasa(e.tasa)} · ${e.d}`],
  ...datosDeNotas(e.notas),
]

function lineaDeArancel(f: Fila): Linea {
  return {
    titulo: `${f.c.slice(0, 4)}.${f.c.slice(4)} — ${descripcion(f)}`,
    datos: [
      ['最惠国税率 (nación más favorecida)', tasa(f.nmf)],
      ['暂定税率 (provisional: según el arancel, rige en lugar de la NMF)', f.provisional ? tasa(f.provisional) : undefined],
      ['普通税率 (tarifa general, sin trato de nación más favorecida)', tasa(f.general)],
      ...datosDeNotas(f.notas),
      ...tabla().ex.filter((e) => e.c === f.c).flatMap(datoDeEx),
      ['Versión', `进出口税则 (${ORIGEN.anio}), SHA-256 del PDF ${ORIGEN.sha256.slice(0, 16)}…`],
    ],
    enlace: ORIGEN.enlace,
  }
}

async function arancel(p: Pedido): Promise<Respuesta> {
  const halladas = lineasDe(p.codigo)
  if ('tipo' in halladas) return halladas
  const { filas, aviso } = halladas
  const lineas = filas.slice(p.desde, p.desde + p.cuantos).map(lineaDeArancel)
  const estado = { tipo: 'parcial', motivo: 'Solo la nación más favorecida, su tasa provisional y la general del arancel; las de acuerdos y preferenciales no están aquí.', enlace: AJUSTE } as const
  const notas = [
    notaDeAnio(),
    'Colombia no figura en la tabla de acuerdos (附6) del ajuste 2027 (medido el 2026-12-29); no se afirma qué tasa aplica a un envío.',
    ...aviso,
  ]
  return { tipo: 'hallado', estado, lineas, total: filas.length, notas }
}

// El decreto 280 es solo de alimentos: capítulos 01 a 23 (excluye tabaco, capítulo 24).
const ULTIMO_CAPITULO_DE_ALIMENTOS = 23

async function requisitos(p: Pedido): Promise<Respuesta> {
  const filas = lineasDe(p.codigo)
  if ('tipo' in filas && filas.tipo === 'codigo_inexistente') return filas
  const capitulo = Number(p.codigo.slice(0, 2))
  if (capitulo > ULTIMO_CAPITULO_DE_ALIMENTOS) {
    return noCubierto(
      `El Decreto GACC 280 aplica solo a alimentos; los requisitos de este producto (capítulo ${p.codigo.slice(0, 2)}) no se consultan aquí.`,
      GACC_280,
    )
  }
  const linea: Linea = {
    titulo: 'GACC Decree No. 280 — registro de productores extranjeros de alimentos ante la aduana china',
    datos: [['Alcance', 'solo productores extranjeros de alimentos; no responde qué exige este código en concreto'], ['Idioma', 'inglés, en la web de la GACC']],
    enlace: GACC_280,
  }
  const sinTexto = 'tipo' in filas && filas.tipo === 'hallado' ? [`No se pudo comprobar el código ${p.codigo} en el arancel: el capítulo ${p.codigo.slice(0, 2)} no viene como texto en el PDF oficial.`] : []
  const estado = { tipo: 'parcial', motivo: 'Solo se enlaza el decreto de registro de alimentos; CIFER y las restricciones por código no admiten consulta automática.', enlace: GACC_280 } as const
  return hallado(estado, [linea], p, [...sinTexto, 'Que aquí solo salga el decreto no significa que no haya otros requisitos (fitosanitarios, licencias, etiquetado).'])
}

async function sanciones(p: Pick<Pedido, 'desde' | 'cuantos'>): Promise<Respuesta> {
  const lineas = await reglamentoDeSanciones()
  const estado = { tipo: 'parcial', motivo: 'Se traslada el reglamento administrativo; la Ley de Aduanas y sus reformas posteriores no.', enlace: URL_REGLAMENTO } as const
  return hallado(estado, lineas, p, ['No se calcula ninguna multa.'])
}

export const CHINA: PortalMercado = {
  descriptor: {
    clave: 'mof_china',
    dominio: 'comercio',
    nombre: 'Ministerio de Finanzas de China — Arancel',
    portal: PORTAL,
    cobertura: `Arancel de importación ${ORIGEN.anio} (tabla empaquetada del PDF oficial), el decreto GACC 280 y el reglamento de sanciones aduaneras en chino.`,
    limitaciones: 'Sin tasas de acuerdos, sin el capítulo 10 (no viene como texto en el PDF), sin impuestos y sin requisitos por código. La tabla se regenera con cada arancel.',
    capacidades: ['ficha'],
  },
  mercado: 'china',
  idioma: 'chino',
  arancel,
  impuestos: async () => noCubierto('No hay una fuente oficial de IVA ni de impuesto al consumo consultable por código por esta vía.', AUTORIDAD_IMPUESTOS),
  requisitos,
  sanciones,
}
