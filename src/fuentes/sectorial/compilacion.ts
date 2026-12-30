import { buscarAvance } from '../../nucleo/documento/lectura.ts'
import { normalizarNumero, tipoCompatible } from '../../nucleo/norma/identidad.ts'
import { mensajeDe } from '../../nucleo/registro.ts'
import { acto, type ActoSectorial, type OpcionesSectorial, type ResultadoSectorial } from './adaptador.ts'
import { DOCS_CANCILLERIA } from './portales/normogramas.ts'

// Radicado de los actos generales del Ministerio de Transporte: año, dependencia 304 y consecutivo; el 20223040045295 es la Resolución 45295 de 2022.
const RADICADO = /^20\d{2}304(\d{7})$/
/** El radicado completo de un acto del que se sabe el número corto. @example radicadoDe('17145', '2023') // '20233040017145' */
export const radicadoDe = (numero: string, anio: string): string => `${anio}304${numero.padStart(7, '0')}`
const RADICADO_CITADO = /\b20\d{12}\b/g
const TIPOS = [[/^decreto/i, 'Decreto'], [/^circular/i, 'Circular'], [/^rac/i, 'RAC']] as const
const ES_TEXTO_DEROGADO = /textos? derogados?/i

const consecutivoDe = (numero: string): string => normalizarNumero(RADICADO.exec(numero)?.[1] ?? numero)

/** Si dos números nombran el mismo acto, uno de ellos quizá con su radicado completo. @example mismoNumero('45295', '20223040045295') // true */
function mismoNumero(a: string, b: string): boolean {
  const [x, y] = [normalizarNumero(a), normalizarNumero(b)]
  if (!x || !y) return false
  return x === y || (RADICADO.test(x) !== RADICADO.test(y) && consecutivoDe(x) === consecutivoDe(y))
}

const mismoActo = (a: ActoSectorial, b: ActoSectorial): boolean => a.anio === b.anio && tipoCompatible(a.tipo, b.tipo) && mismoNumero(a.numero, b.numero)

/** Los actos de una entidad que indexa la compilación jurídica de la Cancillería; el texto derogado de un acto va al final. */
export async function actosCompilados(entidad: { readonly nombre: string; readonly patron: RegExp }, { texto, tipo, anio }: OpcionesSectorial): Promise<ActoSectorial[]> {
  if (!texto) return []
  const hallados = await buscarAvance({ buscador: 'prueba-mre', quien: `la Cancillería, que indexa actos de ${entidad.nombre},` }, texto)
  return hallados
    .filter((h) => entidad.patron.test(h.entidad) && h.link)
    .map((h) =>
      acto({
        tipo: TIPOS.find(([patron]) => patron.test(h.tipo))?.[1] ?? 'Resolución',
        // El epígrafe cita radicados de otros actos: solo vale el que termina en el número de este.
        numero: `${h.nombre} ${h.epigrafe}`.match(RADICADO_CITADO)?.find((r) => mismoNumero(r, h.numero)) ?? h.numero,
        anio: h.year,
        emisor: h.entidad,
        epigrafe: h.epigrafe || h.nombre,
        url: new URL(h.link, DOCS_CANCILLERIA).toString(),
      }),
    )
    .filter((a) => (!tipo || tipoCompatible(tipo, a.tipo)) && (!anio || a.anio === anio))
    .sort((a, b) => Number(ES_TEXTO_DEROGADO.test(a.epigrafe)) - Number(ES_TEXTO_DEROGADO.test(b.epigrafe)))
}

/** Completa lo que halló el portal con otras vías oficiales: el mismo acto toma la dirección que se puede leer y los demás se añaden; el número pedido se devuelve como se pidió. */
export async function conOtrasVias(base: ResultadoSectorial, { numero, limite }: OpcionesSectorial, vias: ReadonlyArray<() => Promise<ReadonlyArray<ActoSectorial>>>): Promise<ResultadoSectorial> {
  const extras: ActoSectorial[] = []
  const fallos: string[] = []
  for (const via of vias) {
    try {
      extras.push(...(await via()))
    } catch (e) {
      fallos.push(`No se pudo consultar otra vía oficial de lectura: ${mensajeDe(e)}`)
    }
  }
  const items = base.items.map((a) => {
    const otra = extras.find((e) => mismoActo(a, e) && !ES_TEXTO_DEROGADO.test(e.epigrafe))
    return otra ? { ...a, url: otra.url } : a
  })
  for (const e of extras) if (!items.some((a) => mismoActo(a, e))) items.push(e)
  const pedidos = items.map((a) => (numero && mismoNumero(a.numero, numero) ? { ...a, numero } : a))
  return { items: pedidos.slice(0, limite), total: Math.max(base.total ?? 0, items.length), nota: [base.nota, ...fallos].filter(Boolean).join(' ') }
}
