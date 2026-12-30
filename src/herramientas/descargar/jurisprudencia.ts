import * as consejo from '../../fuentes/jurisprudencia/consejoestado/index.ts'
import { SALAS } from '../../fuentes/jurisprudencia/suprema/index.ts'
import { destinoDe as deConsejo, votoAparte } from '../jurisprudencia/consejo.ts'
import { destinoDe as deConstitucional } from '../jurisprudencia/constitucional.ts'
import type { Cargada, Destino } from '../jurisprudencia/lectura.ts'
import type { Corte } from '../jurisprudencia/pedido.ts'
import { destinoDeCcb, destinoDeJep, destinoDeSupersociedades } from '../jurisprudencia/relatorias.ts'
import { destinoDe as deSic } from '../jurisprudencia/sic.ts'
import { destinoDe as deSuprema } from '../jurisprudencia/suprema.ts'
import { radicadoOMuere } from '../../nucleo/citas/index.ts'
import { exigir } from '../../nucleo/parse/errores.ts'
import { registrar } from '../../nucleo/registro.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { type Documento, documentoDeTexto, documentoOriginal } from './documento.ts'

const CENSURADA = 'La fuente oculta las cédulas (y los correos personales) al leer: se guardó el texto censurado y no el original.'
// SAMAI sirve sus ficheros desde este almacén (medido el 2026-12-29).
const ALMACEN_DE_SAMAI = 'https://sacsjsamai1.blob.core.windows.net'
const ENLACE = /^(?:URL|Visor|Ficha del proceso):\s*(https?:\S+)/m

type Relatoria = {
  /** La clave de FUENTES. */
  readonly fuente: string
  readonly portal: string
  readonly censura?: true
  /** El nombre del fichero a partir del texto leído, cuando el identificador no dice nada. */
  readonly nombreDe?: (cuerpo: string) => string | undefined
  obtener(id: string, r: Relatoria): Promise<Documento>
}

async function deDestino(nombre: string, destino: Destino, r: Relatoria): Promise<Documento> {
  const c = await destino.cargar()
  if (typeof c !== 'string' && 'noHallada' in c) throw new Error(c.noHallada)
  const texto = (x: Cargada): string => `${x.cabecera.join('\n')}\n\n${x.texto}`
  const cuerpo = typeof c === 'string' ? c : texto(c)
  const titulo = cuerpo.split('\n')[0]!
  return documentoDeTexto({ nombre: r.nombreDe?.(cuerpo) ?? nombre, titulo, url: ENLACE.exec(cuerpo)?.[1] ?? r.portal, cuerpo, aviso: r.censura && CENSURADA })
}

const nombreDeSic = (cuerpo: string): string | undefined => {
  const [, clase, fecha, expediente] = /^(Sentencia|Auto) del (\d{4}-\d{2}-\d{2}), expediente ([\d-]+)/m.exec(cuerpo) ?? []
  return expediente && `${clase}-sic-${expediente}-${fecha}`
}

const nombreDeSupersociedades = (cuerpo: string): string | undefined => {
  const [, clase, numero, anio] = /^(Sentencia|Concepto)\b[^\n]*?(\d{3}-\d+) del (\d{4})-\d{2}-\d{2}/m.exec(cuerpo) ?? []
  return numero && `${clase}-supersociedades-${numero}-${anio}`
}

const SUFIJO_DE_VOTO = { salvamentos: '-salvamento-de-voto', aclaraciones: '-aclaracion-de-voto' } as const

const ultimo = (ruta: string): string => ruta.split('/').at(-1)!.replace(/\.\w+$/, '')

/** Un radicado identifica un proceso: vale si tiene una sola providencia con id; si no, se listan. */
async function idDeConsejo(texto: string): Promise<consejo.IdProvidencia> {
  if (texto.includes(':')) return consejo.idDeTexto(texto)
  const ids = (await consejo.porRadicado(radicadoOMuere(texto).formateado)).flatMap((p) => p.id ?? [])
  const [unico] = ids
  exigir(unico && ids.length === 1, ids.length ? `El radicado ${texto} tiene ${ids.length} providencias: elige una, ${ids.map((i) => `consejo_estado:${i}`).join(', ')}.` : `SAMAI no tiene ninguna providencia titulada del radicado ${texto}.`)
  return unico
}

async function delConsejo(pedido: string, r: Relatoria): Promise<Documento> {
  const id = await idDeConsejo(pedido)
  const hallada = await consejo.leer(id)
  const doc = hallada?.doc
  const nombre = `consejo-estado-${id.split(':')[0]}`
  if (!hallada || !doc?.url) return deDestino(nombre, deConsejo(id), r)
  // La dirección del fichero lleva un permiso temporal: el origen citable es la ficha del proceso, y no se repite en un error.
  try {
    const fichero = await documentoOriginal(nombre, doc.url, { nombre: 'el Consejo de Estado', dominios: [r.portal, ALMACEN_DE_SAMAI] })
    const voto = votoAparte(doc)
    // El nombre que sirve SAMAI es su código interno: solo se conserva que sea un voto particular.
    return { ...fichero, nombre: `${nombre}${voto ? SUFIJO_DE_VOTO[voto.clave] : ''}`, origen: hallada.prov.url, ...(voto && { aviso: voto.aviso }) }
  } catch (e) {
    registrar({ aviso: 'no se pudo bajar el fichero de SAMAI', error: e instanceof Error ? e.name : typeof e })
    const texto = await deDestino(nombre, deConsejo(id), r)
    return { ...texto, aviso: `No se pudo bajar el fichero original de SAMAI: se guardó el texto. Ficha: ${hallada.prov.url}` }
  }
}

function deLaSuprema(pedido: string, r: Relatoria): Promise<Documento> {
  const [dicha = '', ...resto] = pedido.split(':')
  const sala = SALAS.find((s) => s.toLowerCase() === dicha.trim().toLowerCase())
  const ruta = resto.join(':')
  exigir(sala && ruta, `Una providencia de la Suprema se pide como "suprema:<sala>:<ruta>", con la sala (${SALAS.join(', ')}) y la ruta que dio la lista.`)
  return deDestino(`suprema-${sala}-${ultimo(ruta)}`, deSuprema(ruta, sala), r)
}

/** Cada corte con la forma de pedir sus documentos; el tipo obliga a declarar una corte nueva. */
export const RELATORIAS: Readonly<Record<Corte, Relatoria>> = {
  constitucional: { fuente: 'corte', portal: 'https://www.corteconstitucional.gov.co/relatoria', obtener: (id, r) => deDestino(`sentencia-${ultimo(id.replace(/\/(\d{2,4})$/, '-$1'))}`, deConstitucional(`ruta="${id}"`, id, id.includes('/') && !/\.html?$/i.test(id) ? id : ultimo(id)), r) },
  suprema: { fuente: 'suprema', portal: 'https://consultaprovidenciasbk.cortesuprema.gov.co/', obtener: deLaSuprema },
  consejo_estado: { fuente: 'consejo', portal: 'https://samai.consejodeestado.gov.co', obtener: delConsejo },
  sic: { fuente: 'sic_relatoria', portal: 'https://relatoria.sic.gov.co', censura: true, nombreDe: nombreDeSic, obtener: (id, r) => deDestino(`sic-${id}`, deSic(id), r) },
  jep: { fuente: 'jep_relatoria', portal: 'https://relatoria.jep.gov.co', censura: true, obtener: (id, r) => deDestino(`jep-${ultimo(id)}`, destinoDeJep(id), r) },
  ccb: { fuente: 'ccb_laudos', portal: 'https://bibliotecadigital.ccb.org.co', censura: true, obtener: (id, r) => deDestino(`laudo-ccb-${id}`, destinoDeCcb(id), r) },
  supersociedades: { fuente: 'supersociedades_relatoria', portal: 'https://tesauro.supersociedades.gov.co', censura: true, nombreDe: nombreDeSupersociedades, obtener: (id, r) => deDestino(`supersociedades-${id}`, destinoDeSupersociedades(id), r) },
}

export async function documentoDeProvidencia(ref: string): Promise<Documento> {
  const [corte = '', ...resto] = ref.trim().split(':')
  const r = RELATORIAS[corte.toLowerCase() as Corte]
  const id = resto.join(':').trim()
  exigir(id, `La ref «${ref}» no trae identificador: se pide como "${corte}:<el que da la lista>" (guia://descargar).`)
  if (!activa(r.fuente)) throw new Error(avisoApagada(r.fuente))
  return r.obtener(id, r)
}
