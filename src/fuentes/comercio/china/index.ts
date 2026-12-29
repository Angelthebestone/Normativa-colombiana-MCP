import { gunzipSync } from 'node:zlib'
import { fechaBogota } from '../../../nucleo/fecha.ts'
import { porPrefijo } from '../indice.ts'
import { hallado, type Inexistente, type Linea, noCubierto, type Pedido, type PortalMercado, type Respuesta } from '../tipos.ts'
import { reglamentoDeSanciones, URL_REGLAMENTO } from './sanciones.ts'
import { ORIGEN, TABLA_GZ } from './tabla.ts'

const PORTAL = 'https://gss.mof.gov.cn/gzdt/zhengcefabu/'
const AJUSTE = 'https://gss.mof.gov.cn/gzdt/zhengcefabu/202612/t20261228_4007457.htm'
const GACC_280 = 'http://english.customs.gov.cn/Statics/0a00d5f3-9942-45e9-b960-a559517d0d1b.html'
const AUTORIDAD_IMPUESTOS = 'https://gss.mof.gov.cn/'

type Fila = { readonly c: string; readonly nmf: string; readonly general: string; readonly d: string }
type Tabla = { readonly filas: ReadonlyArray<Fila>; readonly partidas: ReadonlyMap<string, string> }

let leida: Tabla | undefined

// La tabla viaja comprimida: se abre y separa la primera vez que se consulta.
function tabla(): Tabla {
  if (leida) return leida
  const filas: Fila[] = []
  const partidas = new Map<string, string>()
  for (const linea of gunzipSync(Buffer.from(TABLA_GZ, 'base64')).toString('utf8').split('\n')) {
    const [a = '', b = '', c = '', d = ''] = linea.split('\t')
    if (a === 'P') partidas.set(b, c)
    else filas.push({ c: a, nmf: b, general: c, d })
  }
  return (leida = { filas, partidas })
}

const notaDeAnio = (): string => {
  const actual = Number(fechaBogota().slice(0, 4))
  if (ORIGEN.anio === actual) return `Arancel ${ORIGEN.anio}.`
  const cuando = ORIGEN.anio > actual ? `todavía no rige: hoy es ${actual}` : `ya no es el del año en curso (${actual})`
  return `Atención: la tabla es del arancel ${ORIGEN.anio}; ${cuando}. No la presentes como la tasa actual.`
}

function lineasDe(codigo: string): ReadonlyArray<Fila> | Inexistente {
  const filas = porPrefijo(tabla().filas, codigo.slice(0, 8))
  if (filas.length) return filas
  return { tipo: 'codigo_inexistente', detalle: `El arancel ${ORIGEN.anio} del MOF no tiene líneas que empiecen por ${codigo}.`, enlace: ORIGEN.enlace }
}

const descripcion = (f: Fila): string => [tabla().partidas.get(f.c.slice(0, 4)), f.d].filter(Boolean).join(' › ')

const conNota = (tasa: string): string => (/[①-⑳]/.test(tasa) ? `${tasa} (nota del arancel: derecho específico o compuesto; ver el PDF)` : `${tasa} %`)

function lineaDeArancel(f: Fila): Linea {
  return {
    titulo: `${f.c.slice(0, 4)}.${f.c.slice(4)} — ${descripcion(f)}`,
    datos: [
      ['最惠国税率 (nación más favorecida)', conNota(f.nmf)],
      ['普通税率 (tarifa general, sin trato de nación más favorecida)', conNota(f.general)],
      ['Versión', `进出口税则 (${ORIGEN.anio}), SHA-256 del PDF ${ORIGEN.sha256.slice(0, 16)}…`],
    ],
    enlace: ORIGEN.enlace,
  }
}

async function arancel(p: Pedido): Promise<Respuesta> {
  const filas = lineasDe(p.codigo)
  if ('tipo' in filas) return filas
  const lineas = filas.slice(p.desde, p.desde + p.cuantos).map(lineaDeArancel)
  const estado = { tipo: 'parcial', motivo: 'Solo las columnas de nación más favorecida y general de la tabla; las tasas provisionales y las de acuerdos no están aquí.', enlace: AJUSTE } as const
  const notas = [
    notaDeAnio(),
    'Colombia no figura en la tabla de acuerdos (附6) del ajuste 2027 (medido el 2026-12-29); no se afirma qué tasa aplica a un envío.',
    `Las tasas provisionales (附1) pueden rebajar la de nación más favorecida: ${AJUSTE}`,
    'Los símbolos ∆ remiten a notas del arancel.',
    ...(p.codigo.length > 8 ? [`El arancel chino llega a 8 dígitos: se consultó ${p.codigo.slice(0, 8)}.`] : []),
  ]
  return { tipo: 'hallado', estado, lineas, total: filas.length, notas }
}

async function requisitos(p: Pedido): Promise<Respuesta> {
  const filas = lineasDe(p.codigo)
  if ('tipo' in filas) return filas
  const linea: Linea = {
    titulo: 'GACC Decree No. 280 — registro de productores extranjeros de alimentos ante la aduana china',
    datos: [['Alcance', 'productores extranjeros de alimentos; no responde qué exige este código en concreto'], ['Idioma', 'inglés, en la web de la GACC']],
    enlace: GACC_280,
  }
  const estado = { tipo: 'parcial', motivo: 'Solo se enlaza el decreto de registro de alimentos; CIFER y las restricciones por código no admiten consulta automática.', enlace: GACC_280 } as const
  return hallado(estado, [linea], p, ['Que aquí solo salga el decreto no significa que no haya otros requisitos (fitosanitarios, licencias, etiquetado).'])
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
    limitaciones: 'Sin tasas provisionales ni de acuerdos, sin impuestos y sin requisitos por código. La tabla se regenera con cada arancel.',
    capacidades: ['ficha'],
  },
  mercado: 'china',
  idioma: 'chino',
  arancel,
  impuestos: async () => noCubierto('No hay una fuente oficial de IVA ni de impuesto al consumo consultable por código por esta vía.', AUTORIDAD_IMPUESTOS),
  requisitos,
  sanciones,
}
