import type { Dato, Pagina, Portal, Registro, Tramo } from '../../../nucleo/dominios/portal.ts'
import { ArgumentoInvalidoError } from '../../../nucleo/parse/errores.ts'
import { palabrasDeNombre } from '../../../nucleo/parse/soql.ts'
import { colapsarEspacios, paraComparar } from '../../../nucleo/parse/texto.ts'
import { tieneFormaDeSociedad } from '../../../nucleo/dominios/nit.ts'
import { sinConsultarCedula } from '../identidad.ts'
import type { ExtraEmpresa, FiltroEmpresa } from '../tipos.ts'
import { directorio, PAGINA_DIAN, publicados, TIPOS, type Directorio, type Operador, type Tipo } from './directorio.ts'

const numero = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 })

type DelAnio = { readonly anio: number; readonly tipo: Tipo; readonly libro: Directorio }

/** Los dos directorios del año que pidió el agente; sin año, o con uno que no hay, el error dice cuáles publica la DIAN. */
async function delAnio(anio: number | undefined): Promise<ReadonlyArray<DelAnio>> {
  const urls = await publicados()
  const hay = [...new Set([...urls.keys()].map((k) => k.split('-')[1]!))].sort()
  const pedidos = TIPOS.flatMap((tipo) => {
    const url = anio === undefined ? undefined : urls.get(`${tipo}-${anio}`)
    return url ? [{ tipo, url }] : []
  })
  if (!pedidos.length || anio === undefined) {
    throw new ArgumentoInvalidoError(`El directorio de la DIAN se consulta por año: indica anio${anio === undefined ? '' : ` (${anio} no está)`}. Publica: ${hay.join(', ')}.`)
  }
  return Promise.all(pedidos.map(async ({ tipo, url }) => ({ anio, tipo, libro: await directorio(url) })))
}

const datoDe = ({ anio, tipo, libro }: DelAnio, o: Operador | undefined): Dato => {
  const rotulo = `${tipo === 'Importadores' ? 'Importaciones' : 'Exportaciones'} ${anio}${libro.corte ? ` (${libro.corte})` : ''}`
  if (!o) return [rotulo, 'no figura en el directorio de ese año']
  const [valor, unidad] = tipo === 'Importadores' ? ['CIF', 'declaraciones'] : ['FOB', 'registros']
  return [rotulo, `${valor} USD ${numero.format(o.valorUsd)}; peso neto ${numero.format(o.pesoKg)} kg; ${numero.format(o.registros)} ${unidad}; principales subpartidas ${o.subpartidas.join(', ')}`]
}

function registroDe(nit: string, libros: ReadonlyArray<DelAnio>): Registro | undefined {
  const hallados = libros.map((l) => l.libro.porNit.get(nit))
  const primero = hallados.find(Boolean)
  if (!primero) return undefined
  return {
    id: nit,
    titulo: colapsarEspacios(primero.razon),
    datos: [['NIT', nit], ...libros.map((l, i) => datoDe(l, hallados[i]))],
    enlace: PAGINA_DIAN,
    notas: [`Ficheros: ${libros.map((l) => l.libro.url).join(' y ')}.`],
  }
}

async function buscar({ nombre, anio }: FiltroEmpresa, { desde, cuantos }: Tramo): Promise<Pagina> {
  const libros = await delAnio(anio)
  const palabras = palabrasDeNombre(nombre).map(paraComparar)
  const casan = new Map<string, string>()
  for (const { libro } of libros) {
    for (const o of libro.porNit.values()) {
      const razon = paraComparar(o.razon)
      if (palabras.every((p) => razon.includes(p))) casan.set(o.nit, razon)
    }
  }
  const orden = [...casan].sort(([a, x], [b, y]) => x.localeCompare(y) || a.localeCompare(b))
  const registros = orden.slice(desde, desde + cuantos).flatMap(([nit]) => registroDe(nit, libros) ?? [])
  return { registros, hayMas: orden.length > desde + cuantos, nota: `Año ${anio}: ${orden.length} personas jurídicas casan el nombre.` }
}

async function leer(id: string, extra: ExtraEmpresa): Promise<Registro | undefined> {
  if (!tieneFormaDeSociedad(id)) return sinConsultarCedula(id, PAGINA_DIAN)
  return registroDe(id, await delAnio(extra?.anio))
}

export const DIAN_COMERCIO: Portal<FiltroEmpresa, ExtraEmpresa> = {
  descriptor: {
    clave: 'dian_comercio',
    dominio: 'empresa',
    nombre: 'DIAN — directorio de importadores y exportadores',
    portal: PAGINA_DIAN,
    cobertura: 'Personas jurídicas que importaron o exportaron en el año pedido: valor CIF o FOB en dólares, peso neto, número de declaraciones o registros y principales subpartidas arancelarias.',
    limitaciones: 'Se consulta con fuente="dian_comercio" y anio. Acumulado anual (el año en curso es parcial), sin personas naturales; no dice proveedores, clientes ni productos.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: '899999068',
  esId: tieneFormaDeSociedad,
  buscar,
  leer,
}
