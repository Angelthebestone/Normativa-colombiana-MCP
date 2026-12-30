import { dominiosDeRef, fuenteDeRef } from '../../fuentes/normas/registro.ts'
import { leerCompleta } from '../../fuentes/senado/index.ts'
import { destinoDe, documentoCompleto, type NormaCargada } from '../norma/lectura.ts'
import { proyectoDeRef } from '../norma/proyectos.ts'
import { pedidoEntero } from '../norma/validacion.ts'
import { type Ref, refDeTexto } from '../../nucleo/norma/fuente.ts'
import { mensajeDe } from '../../nucleo/registro.ts'
import { activa, avisoApagada } from '../../nucleo/respuesta/alcance.ts'
import { type Documento, documentoDeBytes, documentoDeTexto, documentoOriginal, type Pedido } from './documento.ts'

const ENLACE_A_FICHERO = /\.(?:pdf|docx?|xlsx?|zip)(?:$|\/)/i
const CENSURADA = 'La fuente oculta datos personales de este texto: se guardó el texto censurado y no el fichero original.'
const NO_ES_VIGENCIA = 'Un fichero guardado no prueba vigencia: compruébala con norma.'

// Varios portales titulan todos sus actos igual («Acto del …»): ahí distingue el final del enlace.
const tituloOEnlace = (titulo: string, url: string): string => (titulo.startsWith('Acto d') ? (url.split(/[?#]/)[0]!.split('/').filter(Boolean).at(-1)?.replace(/\.\w{3,4}$/, '') ?? titulo) : titulo)

function nombreDe({ identidad, ref, titulo, lectura }: NormaCargada): string {
  const [fuente = '', id = '', ...resto] = ref.split(':')
  if (fuente === 'gestor_anexo') return `gestor-${id}-${resto.join(':').split('/').at(-1)!.replace(/\.\w+$/, '')}`
  if (!identidad) return tituloOEnlace(titulo, lectura.url).replace(/\s*\(\.\w+\)$/, '')
  const clave = fuente === 'gestor' ? '' : `-${fuenteDeRef(refDeTexto(ref)).clave}`
  return `${identidad.tipo}-${identidad.numero}-de-${identidad.anio}${clave}`
}

async function original(n: NormaCargada, nombre: string): Promise<Documento | undefined> {
  const { lectura } = n
  if (lectura.censurada) return undefined
  if (lectura.original) return documentoDeBytes(nombre, await lectura.original(), lectura.url)
  const url = lectura.urlPdf ?? lectura.urlFichero ?? (ENLACE_A_FICHERO.test(lectura.url.split(/[?#]/)[0]!) ? lectura.url : undefined)
  if (!url) return undefined
  const ref: Ref = refDeTexto(n.ref)
  return documentoOriginal(nombre, url, { nombre: n.fuente, dominios: dominiosDeRef(ref) })
}

async function deNorma(n: NormaCargada): Promise<Documento> {
  const nombre = nombreDe(n)
  let motivo = n.lectura.censurada ? CENSURADA : undefined
  try {
    const fichero = await original(n, nombre)
    if (fichero) return { ...fichero, aviso: NO_ES_VIGENCIA }
  } catch (e) {
    if (!n.lectura.texto) throw e
    motivo = `No se pudo bajar el fichero original (${mensajeDe(e)}): se guardó el texto.`
  }
  return documentoDeTexto({ nombre, titulo: n.titulo, url: n.lectura.url, cuerpo: documentoCompleto(n), aviso: motivo })
}

async function delSenado(archivo: string, nombre: string): Promise<Documento> {
  if (!activa('senado')) throw new Error(avisoApagada('senado'))
  const l = await leerCompleta(archivo)
  return documentoDeTexto({ nombre, titulo: l.titulo, url: l.url, cuerpo: [...l.ficha, l.texto].join('\n\n') })
}

const NO_ES_NORMA = 'Es un proyecto, NO una norma vigente.'
const PROYECTO = /^\s*proyecto:/i

/** El documento que publica la fuente del proyecto; sin él, su ficha. */
async function deProyecto(ref: string): Promise<Documento> {
  const { proyecto, ficha, documento, origen } = await proyectoDeRef(ref)
  const base = `proyecto-${proyecto.fuente}-${proyecto.id}`
  const nombre = documento ? `${base}-${documento.etapa}` : base
  const deFicha = (motivo: string): Documento => documentoDeTexto({ nombre, titulo: proyecto.titulo, url: proyecto.url, cuerpo: ficha, aviso: `${NO_ES_NORMA} ${motivo}` })
  if (!documento?.url) {
    const gacetas = proyecto.documentos.some((d) => d.gaceta) ? ' Sus textos están en las gacetas de la lista: pídelas con norma.' : ''
    return deFicha(`La fuente no enlaza su texto: se guardó la ficha.${gacetas}`)
  }
  try {
    // El nombre que sirve el portal no dice qué documento es («pdf_v0.pdf»).
    return { ...(await documentoOriginal(nombre, documento.url, origen)), nombre, aviso: `${NO_ES_NORMA} Documento: ${documento.etapa}.` }
  } catch (e) {
    return deFicha(`No se pudo bajar su documento (${mensajeDe(e)}): se guardó la ficha.`)
  }
}

/** Una norma entera por su ref o por tipo, número, año e institución; con varias coincidencias falla y las lista. */
export async function documentoDeNorma(p: Pedido): Promise<Documento> {
  if (p.ref !== undefined && PROYECTO.test(p.ref)) return deProyecto(p.ref)
  const ref = p.ref === undefined ? undefined : refDeTexto(p.ref)
  if (ref?.fuente === 'senado') return delSenado(ref.archivo, `senado-${ref.archivo}`)
  const destino = await destinoDe(pedidoEntero(p))
  if ('vacio' in destino) throw new Error(destino.vacio)
  if ('lista' in destino) throw new Error(destino.lista)
  if ('senado' in destino) return delSenado(destino.senado.senado, destino.senado.nombre)
  return deNorma(destino.norma)
}
