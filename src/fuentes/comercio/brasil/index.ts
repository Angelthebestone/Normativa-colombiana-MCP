import { fechaBogota } from '../../../nucleo/fecha.ts'
import type { Dato } from '../../../nucleo/dominios/portal.ts'
import { porPrefijo } from '../indice.ts'
import { hallado, type Inexistente, type Linea, type Pedido, type PortalMercado, type Respuesta } from '../tipos.ts'
import { CATEGORIAS, indiceAce, URL_ACE } from './ace.ts'
import { type IndiceNcm, indiceNcm } from './ncm.ts'
import { requisitosDe, URL_LI } from './requisitos.ts'
import { libroSexto, URL_DECRETO } from './sanciones.ts'
import { type FilaGecex, indiceGecex, indiceTipi, PAGINA_GECEX, URL_TIPI } from './tarifas.ts'

const PORTAL = 'https://www.gov.br/siscomex/pt-br'
const DIGITOS_NCM = 8
const LC_214 = '2027-01-01'

type Lineas = { readonly ncm: IndiceNcm; readonly pedidas: ReadonlyArray<IndiceNcm['lineas'][number]> }

async function lineasDe(codigo: string): Promise<Lineas | Inexistente> {
  const ncm = await indiceNcm()
  const pedidas = porPrefijo(ncm.lineas, codigo.slice(0, DIGITOS_NCM))
  if (pedidas.length) return { ncm, pedidas }
  return { tipo: 'codigo_inexistente', detalle: `La ${ncm.version} no tiene líneas que empiecen por ${codigo}.`, enlace: PORTAL }
}

const vigente = (f: FilaGecex): boolean => !/^\d{4}-/.test(f.hasta) || f.hasta >= fechaBogota()

const periodo = (f: FilaGecex): string => [f.desde && `desde ${f.desde}`, f.hasta && f.hasta !== '-' && `hasta ${f.hasta}`].filter(Boolean).join(' ')

const NOMBRES: Readonly<Record<string, string>> = {
  I: 'TEC (arancel externo común, anexo I)',
  II: 'Alícuota aplicada (anexo II)',
  IV: 'Reducción por desabastecimiento (anexo IV)',
  V: 'Excepción LETEC (anexo V)',
  VI: 'Bienes de informática y capital (anexo VI)',
  VIII: 'Concesión OMC (anexo VIII)',
  IX: 'Elevación por desequilibrio (anexo IX)',
  X: 'Automotores (anexo X)',
  XI: 'Lista temporal LETEC+ (anexo XI)',
}

function datoDeGecex(f: FilaGecex): Dato {
  const partes = [
    `${f.tasa} %`,
    f.ex && f.ex !== '-' ? `Ex ${f.ex}` : '',
    f.cota && f.cota !== '-' ? `cuota ${f.cota}` : '',
    periodo(f),
    f.acto ? `acto ${f.acto}` : '',
  ]
  return [NOMBRES[f.anexo] ?? `Anexo ${f.anexo}`, partes.filter(Boolean).join(' · ')]
}

const TOPE_ACE = 8

const textoDeAce = (f: { readonly c: string; readonly d: string; readonly k: string; readonly n: string }): string => {
  const categoria = f.k ? `categoría ${f.k}: ${CATEGORIAS[f.k] ?? 'ver el anexo II del acuerdo'}` : 'sin categoría en este apéndice (régimen aparte)'
  const nota = f.n ? ` · con nota explicativa ${f.n}, que puede condicionarlo: su texto no está en este apéndice, ver el acuerdo` : ''
  return `ACE 72, línea NALADI/SH 96 ${f.c}: ${f.d} — ${categoria}${nota}`
}

// NALADI/SH 96 no tiene las subpartidas de versiones posteriores del SA (0603.11 es 0603.10): se muestra la partida, sin convertir.
async function notasDeAce(codigo: string): Promise<ReadonlyArray<string>> {
  const { filas } = await indiceAce()
  const [seis, partida] = [codigo.slice(0, 6), codigo.slice(0, 4)]
  const exactas = porPrefijo(filas, seis)
  const ace = exactas.length ? exactas : porPrefijo(filas, partida)
  if (!ace.length) return [`ACE 72 (Colombia): el apéndice no trae ninguna línea NALADI de la partida ${partida}; no significa que no haya preferencia. ${URL_ACE}`]
  return [
    ...(exactas.length ? [] : [`ACE 72: no hay línea NALADI/SH 96 con los dígitos ${seis}; las siguientes son de la partida ${partida}: verifica cuál corresponde.`]),
    ...ace.slice(0, TOPE_ACE).map(textoDeAce),
    ...(ace.length > TOPE_ACE ? [`ACE 72: ${ace.length - TOPE_ACE} líneas más no mostradas; ver ${URL_ACE}`] : []),
  ]
}

async function arancel(p: Pedido): Promise<Respuesta> {
  const l = await lineasDe(p.codigo)
  if ('tipo' in l) return l
  const gecex = await indiceGecex()
  const lineas: Linea[] = []
  for (const n of l.pedidas.slice(p.desde, p.desde + p.cuantos)) {
    const filas = porPrefijo(gecex.filas, n.c).filter(vigente)
    lineas.push({
      titulo: `${n.c} — ${n.d}`,
      datos: filas.map(datoDeGecex),
      enlace: PAGINA_GECEX,
    })
  }
  const notas = [
    ...(await notasDeAce(p.codigo.slice(0, DIGITOS_NCM))),
    `Versiones: ${l.ncm.version}; fichero ${gecex.archivo}; anexo I: ${gecex.actualizado['I'] ?? 'sin fecha'}.`,
    'Los anexos IV, V, VI, VIII, IX y X prevalecen sobre la TEC y la alícuota aplicada (lo dice el propio anexo); aquí no se elige cuál aplica.',
    `La preferencia del ACE 72 usa NALADI/SH 96 (${URL_ACE}), distinta de la NCM: verifica la correspondencia. Exige certificado de origen, que no se comprueba.`,
    ...(p.codigo.length > DIGITOS_NCM ? [`La NCM llega a 8 dígitos: se consultó ${p.codigo.slice(0, DIGITOS_NCM)}.`] : []),
  ]
  return { tipo: 'hallado', estado: { tipo: 'cubierto' }, lineas, total: l.pedidas.length, notas }
}

const notaPisCofins = (): string => {
  const base = 'PIS-Importação (2,1 %) y COFINS-Importação (9,65 %), art. 8 de la Lei 10.865/2004, con excepciones por NCM'
  const link = 'https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm'
  return fechaBogota() >= LC_214
    ? `Según la medición del 2026-12-29, la LC 214/2025 revocó ${base} desde el ${LC_214}: verifica la CBS vigente en ${link}.`
    : `Según la medición del 2026-12-29: ${base}; la LC 214/2025 los revoca desde el ${LC_214}: ${link}.`
}

async function impuestos(p: Pedido): Promise<Respuesta> {
  const l = await lineasDe(p.codigo)
  if ('tipo' in l) return l
  const { filas } = await indiceTipi()
  const lineas: Linea[] = l.pedidas.slice(p.desde, p.desde + p.cuantos).map((n) => {
    const ipi = porPrefijo(filas, n.c)
    const datos: ReadonlyArray<Dato> = ipi.length
      ? ipi.map((f) => [`IPI${f.ex ? ` Ex ${f.ex}` : ''}`, f.tasa === 'NT' ? 'NT (no gravado)' : `${f.tasa} %`])
      : [['IPI', 'la TIPI no trae esta NCM: no significa que no grave']]
    return { titulo: `${n.c} — ${n.d}`, datos, enlace: URL_TIPI }
  })
  const estado = { tipo: 'parcial', motivo: 'Solo IPI por NCM. El ICMS es estatal y no se consulta.', enlace: URL_TIPI } as const
  const notas = [notaPisCofins(), 'La TIPI sale del fichero vigente de Receita Federal al consultar; desde 2027 la LC 214 reduce a cero parte del IPI.']
  return { tipo: 'hallado', estado, lineas, total: l.pedidas.length, notas }
}

async function requisitos(p: Pedido): Promise<Respuesta> {
  const l = await lineasDe(p.codigo)
  if ('tipo' in l) return l
  const { lineas, aviso } = await requisitosDe(p.codigo.slice(0, DIGITOS_NCM))
  const estado = { tipo: 'parcial', motivo: 'Solo el tratamiento administrativo de los órganos anuentes que se publica por código; las reglas por descripción no se cruzan.', enlace: URL_LI } as const
  const sinFilas = lineas.length ? [] : ['Ninguna fila de órgano anuente casa con este código: no significa que no haya requisitos.']
  return hallado(estado, lineas, p, [...sinFilas, aviso])
}

async function sanciones(p: Pick<Pedido, 'desde' | 'cuantos'>): Promise<Respuesta> {
  const lineas = await libroSexto()
  const estado = { tipo: 'parcial', motivo: 'Se traslada el Livro VI del Regulamento Aduaneiro; otras leyes sancionatorias no.', enlace: URL_DECRETO } as const
  return hallado(estado, lineas, p, ['No se calcula ninguna multa.'])
}

export const BRASIL: PortalMercado = {
  descriptor: {
    clave: 'siscomex',
    dominio: 'comercio',
    nombre: 'Gobierno de Brasil — Siscomex, Gecex y Receita',
    portal: PORTAL,
    cobertura: 'NCM, arancel externo y aplicado con sus excepciones, IPI, preferencia del ACE 72, tratamiento administrativo y el libro de sanciones del Regulamento Aduaneiro.',
    limitaciones: 'Sin ICMS ni cálculo de tributos. La preferencia está en NALADI/SH 96 y no se convierte. Siscomex para a diario de 01:00 a 03:00 de Brasilia y admite 10 descargas de la NCM por hora.',
    capacidades: ['ficha'],
  },
  mercado: 'brasil',
  idioma: 'portugués',
  arancel,
  impuestos,
  requisitos,
  sanciones,
}
