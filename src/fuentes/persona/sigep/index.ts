import type { Pagina, Portal, Registro, Tramo } from '../../../nucleo/dominios/portal.ts'
import { leerHtml, type Nodo } from '../../../nucleo/html/index.ts'
import { cuerpoOk, formulario, pedir } from '../../../nucleo/http/index.ts'
import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { notaPorNombre, paginarPorTramo, resumir, sinNombre, textoNodo } from '../seleccion.ts'
import type { FiltroPersona } from '../tipos.ts'

const ORIGEN = 'https://www.funcionpublica.gov.co'
const BUSCADOR = `${ORIGEN}/dafpIndexerBHV/hvSigep/index`
const DETALLE = `${ORIGEN}/dafpIndexerBHV/hvSigep/detallarHV/`
const QUE = 'SIGEP II (dafpIndexerBHV de Función Pública)'
const ID_SIGEP = /^[A-Z]?\d+(?:-\d+){1,3}$/
const POR_PAGINA = 10
const MAX_ITEMS = 12

// Se omite datosContacto (correo, teléfono, fax y municipio de nacimiento).
const CAMPOS_DETALLE: ReadonlyArray<readonly [string, string]> = [
  ['Cargo actual', '.cargo_funcionario'],
  ['Entidad', '.institucion_funcionario'],
  ['Dependencia', '.dependencia_funcionario'],
]

function parsearTarjeta(fila: Nodo): Registro {
  const enlace = fila.find('a[href*="detallarHV/"]').first()
  const id = /detallarHV\/([^"?#]+)/i.exec(enlace.attr('href') ?? '')?.[1]?.trim()
  if (!id || !ID_SIGEP.test(id)) throw new CanarioError(`${QUE}: una tarjeta ya no trae un id detallarHV válido`)
  const titulo = textoNodo(enlace)
  if (!titulo) throw new CanarioError(`${QUE}: una tarjeta llegó sin nombre`)
  const span = (i: number): string | undefined => textoNodo(fila.find('span').eq(i))
  // El cuarto span mezcla correo/teléfono antes de la última barra: solo se toma «CIUDAD - DEPARTAMENTO».
  const ultimo = colapsarEspacios(span(3)?.split('/').at(-1) ?? '')
  const ubicacion = /^[^\d@]+ - [^\d@]+$/.test(ultimo) ? ultimo : undefined
  return { id, titulo, datos: [['Vínculo', span(1)], ['Entidad', span(2)], ['Ubicación laboral', ubicacion]], enlace: `${DETALLE}${id}` }
}

function parsearBusqueda(html: string): { readonly registros: ReadonlyArray<Registro>; readonly total: number } {
  // El portal escribe el número entre <strong> (medido el 2026-12-24).
  const totalTxt = /La b[uú]squeda devuelve\s*(?:<strong>)?\s*([\d.]+)\s*(?:<\/strong>)?\s*resultados/i.exec(html)?.[1]
  if (!totalTxt) throw new CanarioError(`${QUE}: la búsqueda ya no trae el contador de resultados`)
  const filas = leerHtml(html).find('tr.odd, tr.even').filter((tr) => tr.find('a[href*="detallarHV/"]').length > 0)
  return { registros: filas.mapa(parsearTarjeta), total: Number(totalTxt.replace(/\./g, '')) }
}

async function pedirPagina(nombre: string, offset: number): Promise<{ readonly registros: ReadonlyArray<Registro>; readonly total: number }> {
  const r = offset === 0
    ? await pedir(BUSCADOR, { ...formulario({ query: nombre, find: 'Buscar' }), abreSesion: true })
    : await pedir(`${BUSCADOR}?${new URLSearchParams({ find: 'FindNext', query: nombre, offset: String(offset), max: String(POR_PAGINA) }).toString()}`, { abreSesion: true })
  return parsearBusqueda(cuerpoOk(r, QUE, offset === 0 ? 'buscar' : `paginar (offset ${offset})`))
}

function parsearDetalle(id: string, html: string): Registro | undefined {
  if (/No se encontr[oó] la hoja de vida/i.test(html)) return undefined
  if (!/zona_directorio_detail/i.test(html)) throw new CanarioError(`${QUE}: detallarHV ya no trae el bloque zona_directorio_detail`)
  const doc = leerHtml(html)
  const titulo = textoNodo(doc.find('.nombre_funcionario').first())
  if (!titulo) throw new CanarioError(`${QUE}: detallarHV ya no trae el campo nombre_funcionario`)
  const formacion = doc.find('#formacionAcademica li').mapa(textoNodo)
  const experiencia = doc.find('#experienciaLaboral tbody tr').mapa((tr) => {
    const c = tr.find('td').mapa((td) => textoNodo(td) ?? '')
    return c.length >= 4 && (c[0] || c[1]) ? `${c[0]} — ${c[1]} (${c[2]} a ${c[3]})` : undefined
  })
  return {
    id,
    titulo,
    datos: [
      ...CAMPOS_DETALLE.map(([etiqueta, sel]) => [etiqueta, textoNodo(doc.find(sel).first())] as const),
      ['Formación académica', resumir(formacion, MAX_ITEMS, '; ')],
      ['Experiencia laboral', resumir(experiencia, MAX_ITEMS, '; ')],
    ],
    enlace: `${DETALLE}${id}`,
  }
}

async function buscar(filtro: FiltroPersona, tramo: Tramo): Promise<Pagina> {
  const nombre = filtro.nombre ?? ''
  return { ...(await paginarPorTramo(tramo, POR_PAGINA, (p) => pedirPagina(nombre, p * POR_PAGINA))), nota: notaPorNombre(filtro) }
}

async function leer(id: string): Promise<Registro | undefined> {
  // abreSesion: sin copia en disco, porque la página trae correo, teléfono y municipio de nacimiento.
  const r = await pedir(`${DETALLE}${id}`, { abreSesion: true })
  return r.status === 404 ? undefined : parsearDetalle(id, cuerpoOk(r, QUE, 'leer la hoja de vida'))
}

export const SIGEP: Portal<FiltroPersona> = {
  descriptor: {
    clave: 'sigep',
    dominio: 'persona',
    nombre: 'SIGEP II — Directorio de Servidores Públicos',
    portal: `${ORIGEN}/sigep2/directorio`,
    cobertura: 'Directorio público de hojas de vida de servidores públicos y contratistas de Función Pública (SIGEP II, dafpIndexerBHV): nombre, entidad, cargo, dependencia, tipo de vínculo, formación académica y experiencia laboral.',
    limitaciones: 'Solo incluye hojas de vida publicadas e indexadas; su vigencia depende del reporte de cada persona y entidad. No se exponen correos, teléfonos, fax, municipio de nacimiento ni documentos. No busca por número de registro profesional.',
    capacidades: ['buscar', 'ficha'],
  },
  ejemploId: 'S1906391-4391-4',
  esId: (id: string): boolean => ID_SIGEP.test(id),
  noAplica: (filtro) => sinNombre('SIGEP II', filtro),
  buscar,
  leer,
}
