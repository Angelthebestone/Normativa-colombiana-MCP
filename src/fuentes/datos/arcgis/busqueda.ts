import { cuerpoOk, pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { decodificarEntidades, paraComparar } from '../../../nucleo/parse/texto.ts'
import { paginaDe, type Pagina, type Registro, type Tramo } from '../../../nucleo/dominios/portal.ts'
import type { Campos, FiltroDatos } from '../tipos.ts'
import { palabrasDe, raiz, terminosDe } from '../palabras.ts'
import { texto, traerJson, type ConfigArcgis } from './rest.ts'

type Servicio = { readonly nombre: string; readonly tipo: string }
type ServicioJson = Campos<'name' | 'type'>
type CarpetaJson = Campos<'services' | 'folders'>

const SERVICIOS_SOPORTADOS = new Set(['FeatureServer', 'MapServer'])

export const tituloServicio = (nombre: string): string => (nombre.split('/').at(-1) ?? nombre).replaceAll('_', ' ')

function serviciosDeCarpeta(data: CarpetaJson, que: string): ReadonlyArray<Servicio> {
  if (!Array.isArray(data.services) || !Array.isArray(data.folders)) {
    throw new CanarioError(`${que}: el listado REST ya no trae "services" y "folders"`)
  }
  return (data.services as ReadonlyArray<ServicioJson>).flatMap((s) => {
    const nombre = texto(s.name)
    const tipo = texto(s.type)
    return nombre && tipo && SERVICIOS_SOPORTADOS.has(tipo) ? [{ nombre, tipo }] : []
  })
}

function agregarServicio(porNombre: Map<string, string>, nombre: string, tipo: string): void {
  if (!SERVICIOS_SOPORTADOS.has(tipo)) return
  if (!porNombre.has(nombre) || tipo === 'FeatureServer') porNombre.set(nombre, tipo)
}

function serviciosDeSitemap(xml: string, cfg: ConfigArcgis): ReadonlyArray<Servicio> {
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decodificarEntidades(m[1]!))
  if (!locs.length) throw new CanarioError(`${cfg.descriptor.nombre}: el sitemap REST no trajo ningún servicio`)
  const permitidas = new Set(cfg.carpetas)
  const porNombre = new Map<string, string>()
  const base = `${cfg.descriptor.portal}/`
  for (const loc of locs) {
    if (!loc.startsWith(base)) continue
    const partes = loc.slice(base.length).split('/')
    const tipo = partes.pop() ?? ''
    if (!permitidas.has(partes.length > 1 ? partes[0]! : '')) continue
    agregarServicio(porNombre, partes.join('/'), tipo)
  }
  return [...porNombre.entries()].map(([nombre, tipo]) => ({ nombre, tipo })).sort((a, b) => a.nombre.localeCompare(b.nombre))
}

async function listarServicios(cfg: ConfigArcgis): Promise<ReadonlyArray<Servicio>> {
  if (!cfg.sinSitemap) {
    const r = await pedir(`${cfg.descriptor.portal}?f=sitemap`, { accept: 'application/xml,text/xml', plazo: 30_000 })
    return serviciosDeSitemap(cuerpoOk(r, cfg.descriptor.nombre, 'pedir el sitemap REST'), cfg)
  }
  const porNombre = new Map<string, string>()
  for (const carpeta of cfg.carpetas) {
    const ruta = carpeta ? `${cfg.descriptor.portal}/${carpeta}?f=json` : `${cfg.descriptor.portal}?f=json`
    const data = await traerJson<CarpetaJson>(ruta, `${cfg.descriptor.nombre} (${carpeta || 'raíz'})`)
    for (const { nombre, tipo } of serviciosDeCarpeta(data, cfg.descriptor.nombre)) agregarServicio(porNombre, nombre, tipo)
  }
  return [...porNombre.entries()].map(([nombre, tipo]) => ({ nombre, tipo })).sort((a, b) => a.nombre.localeCompare(b.nombre))
}

const registroListado = ({ descriptor }: ConfigArcgis, { nombre, tipo }: Servicio): Registro => ({
  id: `${nombre}/${tipo}`,
  titulo: tituloServicio(nombre),
  datos: [['Carpeta', nombre.includes('/') ? nombre.split('/')[0] : undefined]],
  enlace: `${descriptor.portal}/${nombre}/${tipo}`,
})

const esLaPalabra = (palabra: string, termino: string): boolean =>
  [palabra, `${palabra}s`, `${palabra}es`].includes(termino) || [`${termino}s`, `${termino}es`].includes(palabra)

/** Los servicios cuyo nombre contiene todos los términos: primero los que los traen como palabra completa. O(servicios × términos). */
function porNombre(todos: ReadonlyArray<Servicio>, terminos: ReadonlyArray<string>): { readonly hallados: ReadonlyArray<Servicio>; readonly nota?: string } {
  if (!terminos.length) return { hallados: todos }
  const contienen = todos.filter((s) => terminos.every((t) => paraComparar(`${s.nombre} ${tituloServicio(s.nombre)}`).includes(raiz(t))))
  const completos = new Set(contienen.filter((s) => terminos.every((t) => palabrasDe(s.nombre).some((p) => esLaPalabra(p, t)))))
  const parciales = contienen.filter((s) => !completos.has(s))
  const aviso = parciales.length ? ` ${completos.size ? `${completos.size} traen las palabras completas y van primero; el resto son coincidencias parciales.` : 'Ningún nombre las trae como palabra completa: son coincidencias parciales.'}` : ''
  return { hallados: [...completos, ...parciales], nota: `Solo busca en el nombre del servicio, no en su descripción.${aviso}` }
}

export async function buscarArcgis(cfg: ConfigArcgis, filtro: FiltroDatos, tramo: Tramo): Promise<Pagina> {
  const { hallados, nota } = porNombre(await listarServicios(cfg), terminosDe(filtro).filter((t) => !cfg.propias?.includes(t)))
  return paginaDe(hallados.slice(tramo.desde), tramo.cuantos, (s) => registroListado(cfg, s), nota)
}
