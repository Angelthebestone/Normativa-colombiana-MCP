import { fechaBogota } from '../../../nucleo/fecha.ts'
import { hallado, type Inexistente, type Linea, type Pedido, type PortalMercado, type Respuesta } from '../tipos.ts'
import { porPrefijo } from '../indice.ts'
import { hmf, mpf } from './cargos.ts'
import { ARCHIVO, indiceHts, type IndiceHts, type LineaHts, type Revision, revisionVigente } from './hts.ts'
import { ALERTAS, alertasDeColombia } from './requisitos.ts'
import { ley1592 } from './sanciones.ts'

const PORTAL = 'https://hts.usitc.gov/'
const NOTA_52 = 'https://hts.usitc.gov/search?query=9903.05.32'

type Consultado = { readonly revision: Revision; readonly indice: IndiceHts; readonly lineas: ReadonlyArray<LineaHts> }

async function consultar(codigo: string): Promise<Consultado | Inexistente> {
  const revision = await revisionVigente()
  const indice = await indiceHts(revision)
  const lineas = porPrefijo(indice.lineas, codigo)
  if (lineas.length) return { revision, indice, lineas }
  return { tipo: 'codigo_inexistente', detalle: `El ${revision.nombre} no tiene líneas que empiecen por ${codigo}.`, enlace: PORTAL }
}

const notaDeAnio = (r: Revision): ReadonlyArray<string> => {
  const actual = Number(fechaBogota().slice(0, 4))
  return r.anio === actual ? [] : [`Atención: la tabla es del ${r.anio} y la consulta es de ${actual}; no la presentes como vigente.`]
}

// El recargo va aparte y sin sumar: el JSON no trae qué códigos exime la nota 52.
function notasDeRecargo({ colombia }: IndiceHts, r: Revision): ReadonlyArray<string> {
  if (!colombia.length) return [`El ${r.nombre} no trae ninguna fila del capítulo 99 que nombre a Colombia; compruébalo en ${PORTAL}.`]
  return colombia.map(
    (c) => `Recargo aparte, no incluido en las tasas de arriba: ${c.n} «${c.g}» — ${c.d}. No se pudo comprobar si este código está exento (nota 52 del capítulo 99, que no viene en el fichero): ${NOTA_52}`,
  )
}

function lineaDeArancel(l: LineaHts, r: Revision): Linea {
  const heredada = l.h ? ' (heredada de la línea de 8 dígitos)' : ''
  return {
    titulo: `${l.n} — ${l.d}`,
    datos: [
      ['Tasa general (NMF)', l.g ? `${l.g}${heredada}` : 'no publicada en esta línea'],
      ['Columna especial (CO figura si hay preferencia del acuerdo; exige origen, que no se comprueba)', l.s || undefined],
      ['Columna 2', l.o || undefined],
      ['Notas de la fuente', l.f || undefined],
      ['Versión', `${r.nombre}, publicada el ${r.fecha}`],
    ],
    enlace: PORTAL,
  }
}

async function arancel(p: Pedido): Promise<Respuesta> {
  const c = await consultar(p.codigo)
  if ('tipo' in c) return c
  const lineas = c.lineas.slice(p.desde, p.desde + p.cuantos).map((l) => lineaDeArancel(l, c.revision))
  const notas = [...notasDeRecargo(c.indice, c.revision), ...notaDeAnio(c.revision), 'Descripciones tal como las publica USITC. Los derechos antidumping y compensatorios no se consultan.']
  return { tipo: 'hallado', estado: { tipo: 'cubierto' }, lineas, total: c.lineas.length, notas }
}

async function impuestos(p: Pedido): Promise<Respuesta> {
  const c = await consultar(p.codigo)
  if ('tipo' in c) return c
  const todas = [await mpf(), await hmf()]
  const estado = { tipo: 'parcial', motivo: 'Solo las tarifas aduaneras MPF y HMF; no se miran impuestos especiales ni internos.', enlace: 'https://www.cbp.gov/' } as const
  return hallado(estado, todas, p, ['Impuestos especiales e internos (como el de petróleo): no se consultan; no significa que no haya.'])
}

async function requisitos(p: Pedido): Promise<Respuesta> {
  const c = await consultar(p.codigo)
  if ('tipo' in c) return c
  const estado = { tipo: 'parcial', motivo: 'Solo las alertas de importación de la FDA para Colombia, que no van por código; APHIS y CBP no admiten consulta automática.', enlace: ALERTAS } as const
  return hallado(estado, await alertasDeColombia(), p, [
    'Para alimentos la FDA exige aviso previo (21 CFR 1.279): https://www.ecfr.gov/current/title-21/section-1.279',
    'Para plantas y flores, APHIS (7 CFR 319): https://www.ecfr.gov/current/title-7/part-319 y https://acir.aphis.usda.gov/s/',
    'Que no salga una alerta del producto no significa que no haya requisitos.',
  ])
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
    cobertura: 'Arancel HTS por revisión con el recargo del capítulo 99 para Colombia, MPF, HMF, alertas de importación de la FDA para Colombia y el 19 U.S.C. § 1592.',
    limitaciones: 'No lee las exenciones del recargo (nota 52), ni antidumping, ni impuestos especiales, ni requisitos de APHIS o CBP.',
    capacidades: ['ficha'],
  },
  mercado: 'eeuu',
  idioma: 'inglés',
  arancel,
  impuestos,
  requisitos,
  sanciones,
}
