import { fechaBogota } from '../../../nucleo/fecha.ts'
import { hallado, type Inexistente, type Linea, type Pedido, type PortalMercado, type Respuesta } from '../tipos.ts'
import { porCodigoNacional } from '../indice.ts'
import { type Fila99, filasPara, notasSoloRusia } from './capitulo99.ts'
import { hmf, mpf } from './cargos.ts'
import { ARCHIVO, indiceHts, type IndiceHts, type LineaHts, type Revision, revisionVigente } from './hts.ts'
import { ALERTAS, alertasDeColombia } from './requisitos.ts'
import { ley1592 } from './sanciones.ts'

const PORTAL = 'https://hts.usitc.gov/'
const NOTA_52 = 'https://hts.usitc.gov/search?query=9903.05.32'

type Consultado = { readonly revision: Revision; readonly indice: IndiceHts; readonly lineas: ReadonlyArray<LineaHts>; readonly aviso: ReadonlyArray<string> }

async function consultar(codigo: string): Promise<Consultado | Inexistente> {
  const revision = await revisionVigente()
  const indice = await indiceHts(revision)
  const { filas, aviso } = porCodigoNacional(indice.lineas, codigo)
  if (filas.length) return { revision, indice, lineas: filas, aviso }
  return { tipo: 'codigo_inexistente', detalle: `El ${revision.nombre} no tiene líneas que empiecen por ${codigo}.`, enlace: PORTAL }
}

const notaDeAnio = (r: Revision): ReadonlyArray<string> => {
  const actual = Number(fechaBogota().slice(0, 4))
  return r.anio === actual ? [] : [`Atención: la tabla es del ${r.anio} y la consulta es de ${actual}; no la presentes como vigente.`]
}

const fila = (f: Fila99): string => `«${f.g}» — ${f.d}`

// Todo va aparte y sin sumar: las listas de las notas 16, 33 y 52 no vienen en el fichero.
function notasDelCapitulo99(indice: IndiceHts, r: Revision, p: Pedido): ReadonlyArray<string> {
  // Quien consulta el propio capítulo 99 ya tiene las filas como líneas.
  if (p.codigo.startsWith('99')) return []
  const { colombia, exenciones, global, exencionesGlobales, medidas } = filasPara(indice.capitulo99, p.codigo)
  if (!colombia.length && !global.length) return [`El ${r.nombre} no trae ninguna fila del capítulo 99 que nombre a Colombia ni recargo global 9903.03.01; compruébalo en ${PORTAL}.`]
  const recargo = colombia.map((c) => `Recargo aparte, no incluido en las tasas de arriba: ${c.n} ${fila(c)}. No se comprueba si este código está exento (nota 52 del capítulo 99): ${NOTA_52}`)
  const recargoGlobal = global.map((g) => `Recargo global publicado en el HTS (el servidor no comprueba si sigue en vigor ni si este código está exento): ${g.n} ${fila(g)}`)
  // Las filas largas solo en la primera página; las siguientes remiten a ella.
  if (p.desde > 0) return [...recargo, ...recargoGlobal, 'Las exenciones y las medidas sectoriales del capítulo 99 van en la página 1.']
  return [
    ...recargo,
    'Exenciones de ese recargo que pueden tocar este capítulo (texto del HTS; no se decide si aplican):',
    ...exenciones.map((f) => `Exención ${f.n}: ${fila(f)}`),
    ...(recargoGlobal.length
      ? [...recargoGlobal, ...exencionesGlobales.map((f) => `Exención de 9903.03.01 (${f.n}): ${fila(f)}`)]
      : []),
    ...(medidas.length
      ? [`Medidas sectoriales del capítulo 99 que pueden tocar el capítulo ${p.codigo.slice(0, 2)}, por sí o como parte o derivado; suman derecho y no se cruzan con el código:`, ...medidas.map((f) => `Medida sectorial ${f.n}: ${fila(f)}`)]
      : []),
  ]
}

const anotarRusia = (nota: string, soloRusia: ReadonlySet<string>): string =>
  nota ? nota.replace(/\b9903\.90\.\d{2}\b/g, (id) => (soloRusia.has(id) ? `${id} (solo Federación de Rusia, según esa partida)` : id)) : ''

const LEYENDA = 'Columna especial: CO figura si hay preferencia del acuerdo (exige origen, que no se comprueba). Columna 2: países sin trato de nación más favorecida; no es la de Colombia.'

function lineaDeArancel(l: LineaHts, soloRusia: ReadonlySet<string>): Linea {
  const heredada = l.h ? ' (heredada de la línea de 8 dígitos)' : ''
  return {
    titulo: `${l.n} — ${l.d}`,
    datos: [
      ['Tasa general (NMF)', l.g ? `${l.g}${heredada}` : 'no publicada en esta línea'],
      ['Columna especial', l.s || undefined],
      ['Columna 2', l.o || undefined],
      ['Notas de la fuente', anotarRusia(l.f, soloRusia) || undefined],
    ],
    enlace: PORTAL,
  }
}

async function arancel(p: Pedido): Promise<Respuesta> {
  const c = await consultar(p.codigo)
  if ('tipo' in c) return c
  const soloRusia = notasSoloRusia(c.indice.capitulo99)
  const lineas = c.lineas.slice(p.desde, p.desde + p.cuantos).map((l) => lineaDeArancel(l, soloRusia))
  const notas = [LEYENDA, ...c.aviso, ...notasDelCapitulo99(c.indice, c.revision, p), ...notaDeAnio(c.revision), `Versión: ${c.revision.nombre}, publicada el ${c.revision.fecha}. Descripciones tal como las publica USITC. Los derechos antidumping y compensatorios no se consultan.`]
  const estado = { tipo: 'parcial', motivo: 'Tasas del HTS y filas del capítulo 99 por capítulo; qué recargo, exención o medida sectorial aplica a un producto no se decide ni se suma.', enlace: PORTAL } as const
  return { tipo: 'hallado', estado, lineas, total: c.lineas.length, notas, compacta: true }
}

async function impuestos(p: Pedido): Promise<Respuesta> {
  const c = await consultar(p.codigo)
  if ('tipo' in c) return c
  const todas = [await mpf(), await hmf()]
  const estado = { tipo: 'parcial', motivo: 'Solo las tarifas aduaneras MPF y HMF; no se miran impuestos especiales ni internos.', enlace: 'https://www.cbp.gov/' } as const
  return hallado(estado, todas, p, [...c.aviso, 'Impuestos especiales e internos (como el de petróleo): no se consultan; no significa que no haya.'])
}

async function requisitos(p: Pedido): Promise<Respuesta> {
  const c = await consultar(p.codigo)
  if ('tipo' in c) return c
  const estado = { tipo: 'parcial', motivo: 'Solo las alertas de importación de la FDA para Colombia, que no van por código; APHIS y CBP no admiten consulta automática.', enlace: ALERTAS } as const
  const alertas = hallado(estado, await alertasDeColombia(), p, [
    ...c.aviso,
    'Para alimentos la FDA exige aviso previo (21 CFR 1.279): https://www.ecfr.gov/current/title-21/section-1.279',
    'Para plantas y flores, APHIS (7 CFR 319): https://www.ecfr.gov/current/title-7/part-319 y https://acir.aphis.usda.gov/s/',
    'Que no salga una alerta del producto no significa que no haya requisitos.',
  ])
  return { ...alertas, compacta: true }
}

async function sanciones(p: Pick<Pedido, 'desde' | 'cuantos'>): Promise<Respuesta> {
  const { lineas, notas } = await ley1592()
  const estado = { tipo: 'parcial', motivo: 'Se traslada el 19 U.S.C. § 1592; el reglamento (19 CFR 171) y otras infracciones no.', enlace: ARCHIVO } as const
  return hallado({ ...estado, enlace: lineas[0]!.enlace }, lineas, p, [...notas, 'No se calcula ninguna multa.'])
}

export const EEUU: PortalMercado = {
  descriptor: {
    clave: 'hts',
    dominio: 'comercio',
    nombre: 'USITC — Harmonized Tariff Schedule',
    portal: PORTAL,
    cobertura: 'Arancel HTS por revisión con el recargo del capítulo 99 para Colombia, sus exenciones y las medidas sectoriales por capítulo, MPF, HMF, alertas de importación de la FDA para Colombia y el 19 U.S.C. § 1592.',
    limitaciones: 'No lee las listas de las notas del capítulo 99 (no cruza exenciones ni medidas con el código), ni antidumping, ni impuestos especiales, ni requisitos de APHIS o CBP.',
    capacidades: ['ficha'],
  },
  mercado: 'eeuu',
  idioma: 'inglés',
  // Las alertas no van por código: en tramos de cinco, la del producto puede quedar en la quinta página.
  porPagina: { requisitos: 30 },
  arancel,
  impuestos,
  requisitos,
  sanciones,
}
