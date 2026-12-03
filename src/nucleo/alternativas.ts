import { sinTildes } from './parse/texto.ts'

export const TESAURO: Record<string, string[]> = {
  cesantias: ['auxilio de cesantía'],
  teletrabajo: ['trabajo remoto'],
  despido: ['terminación del contrato'],
  retencion: ['retención en la fuente'],
  iva: ['impuesto al valor agregado'],
  pension: ['pensión de vejez'],
  salud: ['sistema general de seguridad social en salud'],
  contratacion: ['contratación estatal'],
  licencia: ['licencia ambiental'],
  vigencia: ['vigencia fiscal'],
  jornada: ['jornada de trabajo'],
  salario: ['salario mínimo legal mensual vigente'],
  arbitraje: ['laudo arbitral'],
  estabilidad: ['fuero de estabilidad laboral'],
  presupuesto: ['presupuesto general de la nación'],
}

/** Clave sin tildes y en minúsculas; la expansión, como se escribe. */
export const ABREVIATURAS: Record<string, string> = {
  smlmv: 'salario mínimo legal mensual vigente',
  dur: 'decreto único reglamentario',
  cpc: 'código de procedimiento civil',
  cca: 'código contencioso administrativo',
  cpaca: 'código de procedimiento administrativo y de lo contencioso administrativo',
  cgp: 'código general del proceso',
  cp: 'código penal',
  cpt: 'código procesal del trabajo',
  cpl: 'código procesal laboral',
  cst: 'código sustantivo del trabajo',
  cps: 'código procesal penal',
  cet: 'contrato estatal de trabajo',
  cdi: 'convenio para evitar la doble imposición',
  iva: 'impuesto al valor agregado',
  rte: 'régimen tributario especial',
  pnr: 'programa de las naciones unidas para el desarrollo',
}

export function desarrollarAbreviaturas(termino: string): { abreviatura: string; desarrollo: string } | undefined {
  for (const p of termino.split(/\s+/)) {
    const limpia = p.replace(/[^\w]/g, '')
    if (!limpia) continue
    const desarrollo = ABREVIATURAS[sinTildes(limpia.toLowerCase())]
    if (desarrollo) return { abreviatura: p, desarrollo }
  }
  return undefined
}

export async function conAlternativas<T, R = T[]>(
  buscar: (termino: string) => Promise<T[] | R>,
  termino: string,
  umbral: number,
  itemsDe?: (r: R) => T[],
): Promise<{ items: T[]; variantesUsadas: string[]; resultado?: R }> {
  const variantes: string[] = [termino]
  const sinTildesTermino = sinTildes(termino)
  if (sinTildesTermino !== termino) variantes.push(sinTildesTermino)
  const sinonimo = TESAURO[sinTildesTermino.toLowerCase()]?.[0]
  if (sinonimo && !variantes.includes(sinonimo)) variantes.push(sinonimo)
  // Los portales guardan el texto desarrollado: "SMLMV" a secas no rinde.
  const abreviatura = desarrollarAbreviaturas(termino)
  if (abreviatura && !variantes.includes(abreviatura.desarrollo)) variantes.push(abreviatura.desarrollo)

  const aItems = (r: T[] | R): T[] => (itemsDe && r instanceof Object && 'items' in (r as object) ? itemsDe(r as R) : (r as T[]))
  let mejores: T[] = []
  let conQue = termino
  let mejorResultado: R | undefined
  for (const v of variantes) {
    const r = await buscar(v)
    const its = aItems(r)
    const declaracion = v === termino ? [] : [abreviatura && v === abreviatura.desarrollo ? `${v} = ${abreviatura.abreviatura}` : v]
    if (its.length >= umbral) return { items: its, variantesUsadas: declaracion, resultado: r as R }
    // La original se conserva aunque rinda 0: trae metadatos de la fuente.
    if (v === termino || its.length > mejores.length) {
      mejores = its
      conQue = v
      mejorResultado = r as R
    }
  }
  return { items: mejores, variantesUsadas: conQue === termino ? [] : [conQue], ...(mejorResultado !== undefined ? { resultado: mejorResultado } : {}) }
}
