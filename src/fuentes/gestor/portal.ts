import { mensajeDe } from '../../nucleo/registro.ts'
import { pedir, type Respuesta } from '../../nucleo/http/index.ts'
import { institucionDe, normalizarNombre } from '../../nucleo/norma/instituciones.ts'
import { CanarioError } from '../../nucleo/parse/errores.ts'
import { leerHtml } from '../../nucleo/html/index.ts'
import { paraComparar } from '../../nucleo/parse/texto.ts'

export const BASE_GESTOR = 'https://www.funcionpublica.gov.co/eva/gestornormativo'

export async function traer(url: string, siNoExiste = 'El portal redirigió la consulta en vez de responderla.'): Promise<string> {
  let r: Respuesta
  try {
    r = await pedir(url)
  } catch (e) {
    throw new Error(`No se pudo contactar el Gestor Normativo (${mensajeDe(e)}). Revisa tu conexión o intenta más tarde: el portal a veces está en mantenimiento.`)
  }
  if (r.status >= 300 && r.status < 400) throw new Error(siNoExiste)
  if (r.status !== 200) throw new Error(`El portal respondió ${r.status}.`)
  return r.cuerpo
}

type Opcion = { readonly id: string; readonly nombre: string; readonly comparable: string }
type Catalogos = { readonly tipos: ReadonlyArray<Opcion>; readonly entidades: ReadonlyArray<Opcion> }

let guardados: Catalogos | undefined

async function catalogos(): Promise<Catalogos> {
  if (guardados) return guardados
  const pagina = leerHtml(await traer(`${BASE_GESTOR}/consulta_avanzada.php`))
  const opciones = (id: string): Opcion[] => {
    const lista = pagina.find(`#${id}`)
    if (!lista.length) throw new CanarioError(`no existe el select #${id} en la consulta avanzada`)
    return lista
      .find('option')
      .mapa((o) => ({ id: (o.attr('value') ?? '').trim(), nombre: o.text().trim() }))
      .filter((o) => o.id && o.nombre)
      .map((o) => ({ ...o, comparable: normalizarNombre(o.nombre) }))
  }
  const c = { tipos: opciones('tipodoc'), entidades: opciones('entidad1') }
  if (c.tipos.length < 10) throw new CanarioError(`el catálogo de tipos trae ${c.tipos.length} opciones`)
  return (guardados = c)
}

export async function idDeTipo(tipo: string): Promise<string | undefined> {
  if (/^\d+$/.test(tipo)) return tipo
  const buscado = paraComparar(tipo)
  const { tipos } = await catalogos()
  return (tipos.find((o) => o.comparable === buscado) ?? tipos.find((o) => o.comparable.includes(buscado)))?.id
}

// Cómo rotula el portal a las entidades que no se llaman como su alias.
const ROTULOS: Readonly<Record<string, ReadonlyArray<string>>> = {
  mintrabajo: ['Ministerio de Trabajo', 'Ministerio del Trabajo'],
  minagricultura: ['Ministerio de Agricultura y Desarrollo Rural'],
}

export async function entidadesDe(institucion: string): Promise<string[]> {
  const i = institucionDe(institucion)
  if (!i) return []
  const nombres = new Set((ROTULOS[i.id] ?? i.alias).map(normalizarNombre))
  return (await catalogos()).entidades.filter((e) => nombres.has(e.comparable)).map((e) => e.id)
}
