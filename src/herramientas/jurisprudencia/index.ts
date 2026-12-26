import { exigir } from '../../nucleo/parse/errores.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { soloTexto, type Contenido } from '../../nucleo/respuesta/contenido.ts'
import { escribirLote, exigirLote } from '../lote.ts'
import { pedidoCcb } from './ccb.ts'
import { pedidoConsejo } from './consejo.ts'
import { pedidoConstitucional } from './constitucional.ts'
import { EJEMPLO_LOTE, schema, type Corte, type Crudo, type Elemento, type Parametros } from './esquema.ts'
import { pedidoJep } from './jep.ts'
import type { Pedido } from './pedido.ts'
import { pedidoSic } from './sic.ts'
import { pedidoSupersociedades } from './supersociedades.ts'
import { pedidoSuprema } from './suprema.ts'

export { ANOTACIONES } from '../../nucleo/respuesta/anotaciones.ts'
export { TITULO, DESCRIPCION, esquemaPublicado as schema } from './esquema.ts'
export { GUIA } from './guia.ts'

const CORTE: Readonly<Record<Corte, { readonly nombre: string; readonly fuente: string; readonly pedido: (r: Crudo) => Pedido }>> = {
  constitucional: { nombre: 'Constitucional', fuente: 'corte', pedido: pedidoConstitucional },
  suprema: { nombre: 'Corte Suprema', fuente: 'suprema', pedido: pedidoSuprema },
  consejo_estado: { nombre: 'Consejo de Estado', fuente: 'consejo', pedido: pedidoConsejo },
  sic: { nombre: 'SIC', fuente: 'sic_relatoria', pedido: pedidoSic },
  jep: { nombre: 'JEP', fuente: 'jep_relatoria', pedido: pedidoJep },
  ccb: { nombre: 'Laudos CCB', fuente: 'ccb_laudos', pedido: pedidoCcb },
  supersociedades: { nombre: 'Supersociedades', fuente: 'supersociedades_relatoria', pedido: pedidoSupersociedades },
}
const MODO = { lectura: 'Lectura de una providencia.', lista: 'Lista de providencias.', citada_por: 'Lista de providencias que citan una sentencia.' } as const
const VALEN_PARA_TODAS: ReadonlySet<string> = new Set(['limite', 'limite_caracteres', 'notas', 'cabecera'])

const FALTA_CORTE = `Falta «corte»: di de qué corte es la providencia ("constitucional", "suprema", "consejo_estado", "sic", "jep", "ccb" o "supersociedades"), o pide varias en una llamada con providencias, cada una con su corte. Ejemplo: {corte:"constitucional", tipo:"C", numero:"337", anio:"2011"} o ${EJEMPLO_LOTE}.`

async function escribirUna(r: Crudo): Promise<Contenido> {
  exigir(r.corte, FALTA_CORTE)
  exigir(
    r.seccion !== 'citada_por' || r.corte === 'constitucional',
    `«seccion»="citada_por" solo existe en la Corte Constitucional: es la relación de citantes que mantiene su relatoría. Para leer una providencia de corte="${r.corte}" usa su identificación con seccion o buscar.`,
  )
  const { fuente, pedido } = CORTE[r.corte]
  const p = pedido(r)
  if (!activa(fuente)) return soloTexto(`${MODO[p.clase]}\n${avisoApagada(fuente)}`)
  const texto = await p.escribir()
  if (typeof texto !== 'string') return soloTexto(texto.lectura)
  return soloTexto(p.clase === 'lectura' && !p.cabecera ? texto : `${MODO[p.clase]}\n${texto}`)
}

function etiquetaDe(cruda: Elemento): string {
  const p = Object.fromEntries(Object.entries(cruda).map(([k, v]) => [k, v?.trim()])) as Elemento
  const corte = CORTE[p.corte as Corte]?.nombre ?? (p.corte || 'corte sin identificar')
  const otras = [p.radicado && `radicado ${p.radicado}`, p.id && `id ${p.id}`, p.expediente && `expediente ${p.expediente}`, p.ruta && `ruta "${p.ruta}"`, p.numero && `providencia ${p.numero}`]
  const quien = p.tipo && p.numero ? `${p.tipo}-${p.numero}${p.anio ? ` de ${p.anio}` : ''}` : (otras.find(Boolean) ?? 'providencia sin identificar')
  return [corte, quien, p.sala && `sala ${p.sala}`, p.seccion && `seccion "${p.seccion}"`, p.buscar && `buscar "${p.buscar}"`].filter(Boolean).join(', ')
}

export async function escribir(p: Parametros): Promise<Contenido> {
  const { providencias, ...resto } = p
  if (!providencias) return escribirUna(schema.parse(resto))
  const lote = {
    que: 'providencias' as const,
    elementos: providencias,
    sobran: Object.entries(resto).flatMap(([k, v]) => (v === undefined || VALEN_PARA_TODAS.has(k) ? [] : [k])),
    ejemplo: EJEMPLO_LOTE,
  }
  exigirLote(lote)
  const { limite, limite_caracteres, notas, cabecera } = resto
  return escribirLote<Elemento>({ ...lote, etiquetaDe, escribir: async (e) => escribirUna(schema.parse(e.seccion?.trim() === 'citada_por' ? { ...e, limite } : { ...e, limite, limite_caracteres, notas, cabecera })) })
}
