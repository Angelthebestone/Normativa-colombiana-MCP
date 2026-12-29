import { fechaBogota } from '../../../nucleo/fecha.ts'
import type { Dato } from '../../../nucleo/dominios/portal.ts'
import { porPrefijo } from '../indice.ts'
import { type Inexistente, type Linea, noCubierto, type Pedido, type PortalMercado, type Respuesta, hallado } from '../tipos.ts'
import { indiceBase, type IndiceMx, type LineaMx, PORTADA } from './base.ts'
import { type FilaAcuerdo, indiceAcuerdo, type IndiceAcuerdo, URL_ACUERDO } from './preferencia.ts'

const SENASICA = 'https://sistemasssl.senasica.gob.mx/mcrfi/'
const LEY_ADUANERA = 'https://www.diputados.gob.mx/LeyesBiblio/pdf/LAdua.pdf'
const IVA = 'http://www.ordenjuridico.gob.mx/leyes.php'

type Consultado = { readonly base: IndiceMx; readonly lineas: ReadonlyArray<LineaMx> }

async function consultar(codigo: string): Promise<Consultado | Inexistente> {
  const base = await indiceBase()
  const lineas = porPrefijo(base.lineas, codigo.slice(0, 8))
  if (lineas.length) return { base, lineas }
  return { tipo: 'codigo_inexistente', detalle: `La Base única ${base.archivo} no tiene fracciones que empiecen por ${codigo}.`, enlace: PORTADA }
}

/** «2016-2025: 20.0; 2026: 16.0; desde 2030: 0.0», juntando los años que repiten tasa. */
export function calendario({ anios, tasas }: Pick<FilaAcuerdo, 'anios' | 'tasas'>): string {
  const tramos: { desde: string; hasta: string; tasa: string }[] = []
  anios.forEach((anio, i) => {
    const ultimo = tramos.at(-1)
    if (ultimo && ultimo.tasa === tasas[i]) ultimo.hasta = anio
    else tramos.push({ desde: anio, hasta: anio, tasa: tasas[i]! })
  })
  return tramos.map((t, i) => `${i === tramos.length - 1 ? `desde ${t.desde}` : t.desde === t.hasta ? t.desde : `${t.desde}-${t.hasta}`}: ${t.tasa} %`).join('; ')
}

const anioActual = (): string => fechaBogota().slice(0, 4)

function datoDeFila(f: FilaAcuerdo): Dato {
  const etiqueta = `Alianza del Pacífico, fracción LIGIE 2012 ${f.n} (${f.d})`
  if (!f.anios.length) return [etiqueta, f.tasas.length ? `${f.tasas.join(' / ')} (columnas sin año identificable; ver el acuerdo). ${f.regla}` : `listada sin tasa preferencial: ${f.regla}`]
  const hoy = anioActual()
  const i = f.anios.findLastIndex((a) => a <= hoy)
  const vigente = i < 0 ? '' : `columna ${f.anios[i]}: ${f.tasas[i]} % · `
  return [etiqueta, `${vigente}calendario: ${calendario(f)}`]
}

function datosDePreferencia(codigo: string, acuerdo: IndiceAcuerdo): ReadonlyArray<Dato> {
  const filas = porPrefijo(acuerdo.filas, codigo.slice(0, 6))
  if (filas.length) return filas.map(datoDeFila)
  return [['Alianza del Pacífico', `ninguna fracción LIGIE 2012 con los dígitos ${codigo.slice(0, 6)} figura en las excepciones que rigen para Colombia. El punto 1 dice: «${acuerdo.punto1}»`]]
}

function lineaDeArancel(l: LineaMx, base: IndiceMx, acuerdo: IndiceAcuerdo): Linea {
  return {
    titulo: `${l.n} — ${l.d}`,
    datos: [
      ['IGI general (importación)', l.igi ? (l.igi.startsWith('Ex') ? `${l.igi} (exento)` : `${l.igi} %`) : 'no publicado'],
      ['IGE (exportación)', l.ige || undefined],
      ['Unidad', l.um || undefined],
      ['NICO', l.nicos > 1 ? `${l.nicos} subdivisiones estadísticas` : undefined],
      ...datosDePreferencia(l.c, acuerdo),
      ['Versión', base.archivo],
    ],
    enlace: PORTADA,
  }
}

async function arancel(p: Pedido): Promise<Respuesta> {
  const c = await consultar(p.codigo)
  if ('tipo' in c) return c
  const acuerdo = await indiceAcuerdo()
  const lineas = c.lineas.slice(p.desde, p.desde + p.cuantos).map((l) => lineaDeArancel(l, c.base, acuerdo))
  const estado = { tipo: 'parcial', motivo: 'La preferencia sale del acuerdo publicado en 2016 con fracciones de la LIGIE 2012; las modificaciones posteriores no se revisaron.', enlace: URL_ACUERDO } as const
  const notas = [
    'La fracción vigente y la de 2012 no se convierten: verifica la correspondencia. Exige origen certificado, que no se comprueba.',
    'El TLC entre México y Colombia (G2) puede dar otra preferencia: no se consultó.',
    'Las tasas de IGI son ad valorem salvo que la base diga otra cosa; cuotas compensatorias y precios estimados figuran en requisitos.',
  ]
  return { tipo: 'hallado', estado, lineas, total: c.lineas.length, notas }
}

async function requisitos(p: Pedido): Promise<Respuesta> {
  const c = await consultar(p.codigo)
  if ('tipo' in c) return c
  const lineas: Linea[] = c.lineas.map((l) => ({
    titulo: `${l.n} — ${l.d}`,
    datos: [
      ['Regulaciones que marca la Base única', l.r.join('; ') || 'ninguna marcada: no significa que no haya requisitos'],
      ['Versión', c.base.archivo],
    ],
    enlace: PORTADA,
  }))
  const estado = { tipo: 'parcial', motivo: 'Solo se dice qué acuerdo o regulación marca SNICE, no el requisito concreto; SENASICA se busca por nombre de producto, no por código.', enlace: SENASICA } as const
  return hallado(estado, lineas, p, [`Para vegetales y animales, consulta los requisitos fitozoosanitarios por producto en ${SENASICA}.`])
}

export const MEXICO: PortalMercado = {
  descriptor: {
    clave: 'snice',
    dominio: 'comercio',
    nombre: 'Secretaría de Economía de México — SNICE',
    portal: PORTADA,
    cobertura: 'Fracciones de la LIGIE con arancel general de importación y exportación, regulaciones que marcan y preferencia de la Alianza del Pacífico (DOF 2016).',
    limitaciones: 'La preferencia usa la LIGIE 2012 y no se convierte. Sin impuestos, sin texto de la Ley Aduanera y sin el detalle de SENASICA.',
    capacidades: ['ficha'],
  },
  mercado: 'mexico',
  idioma: 'español',
  arancel,
  impuestos: async () => noCubierto('IVA, IEPS y derecho de trámite aduanero no tienen una fuente consultable verificada por esta vía.', IVA),
  requisitos,
  sanciones: async () => noCubierto('El texto consolidado vigente de la Ley Aduanera no respondió desde esta red (diputados.gob.mx) y las compilaciones accesibles están desfasadas.', LEY_ADUANERA),
}
