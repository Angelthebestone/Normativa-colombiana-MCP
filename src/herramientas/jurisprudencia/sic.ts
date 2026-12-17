import { CARACTERES_POR_DEFECTO } from '../../nucleo/respuesta/lectura.ts'
import * as sic from '../../fuentes/jurisprudencia/sic/index.ts'
import { ArgumentoInvalidoError } from '../../nucleo/parse/errores.ts'
import { alcance } from '../../nucleo/respuesta/alcance.ts'
import {
  CAMPOS_DE_LECTURA,
  aniosDe,
  avisoSeccionConBuscar,
  limiteDe,
  noAplica,
  paginaDe,
  palabrasDe,
  paramsLectura,
  PROCESO,
  seccionDe,
  sobrantes,
  type ClaveProceso,
} from './comun.ts'
import type { Crudo } from './esquema.ts'
import type { ListaSic, Pedido, Respuesta } from './pedido.ts'
import { escribirLectura } from './lectura.ts'
import { listadoSic, sinResultados } from './sic_listado.ts'

const aTipoProvidencia = (valor: string): sic.TipoProvidencia => {
  const clave = valor.trim().toLowerCase()
  if (clave === 'sentencia') return 'Sentencia'
  if (clave === 'auto') return 'Auto'
  throw new ArgumentoInvalidoError(`«tipo» en la SIC es "sentencia" o "auto": recibí «${valor}».`)
}

const aExpediente = (valor: string): { readonly anio: string; readonly numero: string } => {
  const m = /^(\d{2})-(\d+)$/.exec(valor.trim())
  if (!m?.[1] || !m[2]) {
    throw new ArgumentoInvalidoError(
      `«expediente» de la SIC va como lo publica la relatoría: "21-266213" (dos dígitos de año, guion y número): ` +
        `recibí «${valor}».`,
    )
  }
  return { anio: m[1], numero: m[2] }
}

const aProceso = (valor: ClaveProceso): sic.TipoProceso => PROCESO[valor]

function lecturaDe(r: Crudo, id: string): Pedido {
  if (!id.trim()) {
    throw new ArgumentoInvalidoError(
      '«id» necesita el de una lista de la SIC (por ejemplo "QkS5IYIBRbWQiLjBLMIU"); con el expediente también ' +
        'se puede identificar: expediente="21-266213".',
    )
  }
  const avisos = r.expediente === undefined ? [] : ['Se usó id y se ignoró expediente: el id ya identifica la providencia.']
  const sueltos = sobrantes(r, ['corte', 'id', 'expediente', ...CAMPOS_DE_LECTURA])
  if (sueltos.length) {
    noAplica(
      sueltos,
      'una lectura',
      'sic',
      'Con la SIC se lee con el id o el expediente; para listar quita la identificación y usa palabras, tema o ' +
        'tipo_proceso.',
    )
  }
  return { clase: 'lectura', via: { corte: 'sic', id }, params: paramsLectura(r, avisos) }
}

const limiteSic = (valor: number | undefined): number =>
  limiteDe({
    valor,
    defecto: 10,
    maximo: 20,
    corte: 'sic',
    aviso: 'El índice pagina con from/size: usa pagina para avanzar.',
  })

function filtrosDeExpediente(r: Crudo, expediente: string): sic.FiltrosSic {
  return {
    expediente: aExpediente(expediente),
    ...(r.tipo === undefined ? {} : { tipoProvidencia: aTipoProvidencia(r.tipo) }),
    ...(r.tipo_proceso === undefined ? {} : { tipoProceso: aProceso(r.tipo_proceso) }),
    pagina: paginaDe(r.pagina),
    limite: limiteSic(r.limite),
  }
}

function porExpediente(r: Crudo, expediente: string): Pedido {
  if (r.palabras !== undefined || r.tema !== undefined) {
    throw new ArgumentoInvalidoError(
      '«expediente» identifica un proceso y no se combina con palabras o tema: quita la búsqueda para ver sus ' +
        'providencias, o quita el expediente para buscar por texto.',
    )
  }
  if (r.desde !== undefined || r.hasta !== undefined) {
    throw new ArgumentoInvalidoError(
      'Con «expediente» el año ya va dentro de él (21-266213): quita desde/hasta y, si buscas por años, usa ' +
        'palabras con desde/hasta.',
    )
  }
  const sueltos = sobrantes(r, [
    'corte',
    'expediente',
    'tipo',
    'tipo_proceso',
    'pagina',
    'limite',
    'seccion',
    'buscar',
    'limite_caracteres',
  ])
  if (sueltos.length) {
    noAplica(
      sueltos,
      'una lista por expediente',
      'sic',
      'El expediente solo admite tipo, tipo_proceso, pagina, limite y, si hay una sola providencia, ' +
        'seccion/buscar/limite_caracteres.',
    )
  }
  const seccion = seccionDe(r)
  return {
    clase: 'lista',
    corte: 'sic',
    filtros: filtrosDeExpediente(r, expediente),
    porExpediente: true,
    ...(seccion === undefined ? {} : { seccion }),
    ...(r.buscar === undefined ? {} : { buscar: r.buscar }),
    limiteCaracteres: r.limite_caracteres ?? CARACTERES_POR_DEFECTO,
    avisos: [],
  }
}

// `tema` es el tesauro y `palabras` el texto completo: o una o la otra, nunca las dos.
function consultaDeTexto(r: Crudo): { readonly palabras?: string | undefined; readonly tema?: string | undefined } {
  if (r.palabras !== undefined && r.tema !== undefined) {
    throw new ArgumentoInvalidoError(
      '«palabras» y «tema» listan de dos formas: «tema» usa el tesauro oficial de la SIC y «palabras», el texto ' +
        'completo. Usa una sola.',
    )
  }
  const palabras = r.palabras === undefined ? undefined : palabrasDe(r.palabras, undefined).texto
  const tema = r.tema === undefined ? undefined : palabrasDe(r.tema, undefined).texto
  if (palabras === '') {
    throw new ArgumentoInvalidoError('«palabras» necesita un término; sin él se listan las más recientes.')
  }
  if (tema === '') {
    throw new ArgumentoInvalidoError('«tema» necesita un término del tesauro; sin él se listan las más recientes.')
  }
  return { ...(palabras === undefined ? {} : { palabras }), ...(tema === undefined ? {} : { tema }) }
}

function filtrosDeLista(r: Crudo, consulta: { readonly palabras?: string | undefined; readonly tema?: string | undefined }): sic.FiltrosSic {
  return {
    ...(consulta.palabras === undefined ? {} : { texto: consulta.palabras }),
    ...(consulta.tema === undefined ? {} : { tema: consulta.tema }),
    ...(r.tipo === undefined ? {} : { tipoProvidencia: aTipoProvidencia(r.tipo) }),
    ...(r.tipo_proceso === undefined ? {} : { tipoProceso: aProceso(r.tipo_proceso) }),
    ...aniosDe(r.desde, r.hasta),
    pagina: paginaDe(r.pagina),
    limite: limiteSic(r.limite),
  }
}

function listaDe(r: Crudo): ListaSic {
  const sueltos = sobrantes(r, [
    'corte',
    'palabras',
    'tema',
    'tipo',
    'tipo_proceso',
    'desde',
    'hasta',
    'pagina',
    'limite',
  ])
  if (sueltos.length) {
    noAplica(
      sueltos,
      'una lista',
      'sic',
      'Busca con palabras o tema, filtra con tipo, tipo_proceso y los años de desde/hasta, y recorre con pagina ' +
        'y limite; para leer una providencia usa su id o su expediente.',
    )
  }
  return {
    corte: 'sic',
    filtros: filtrosDeLista(r, consultaDeTexto(r)),
    porExpediente: false,
    seccion: undefined,
    buscar: undefined,
    limiteCaracteres: CARACTERES_POR_DEFECTO,
    avisos: [],
  }
}

export function pedidoSic(r: Crudo): Pedido {
  if (r.id !== undefined) return lecturaDe(r, r.id)
  if (r.expediente !== undefined) return porExpediente(r, r.expediente)
  return { clase: 'lista', ...listaDe(r) }
}

export async function escribirListaSic(p: ListaSic): Promise<Respuesta> {
  const pagina = p.filtros.pagina ?? 1
  const r = await sic.buscar(p.filtros)
  if (p.porExpediente && r.total === 1 && pagina === 1) {
    const [unica] = r.items
    if (unica) {
      return escribirLectura(
        { corte: 'sic', id: unica.id },
        {
          seccion: p.seccion,
          buscar: p.buscar,
          desde: 0,
          limiteCaracteres: p.limiteCaracteres,
          notas: 'resumen',
          cabecera: false,
          exacto: false,
          avisos: avisoSeccionConBuscar(p.seccion, p.buscar),
        },
      )
    }
  }
  const uso = alcance([{ clave: 'sic_relatoria', detalle: `${r.items.length} providencia(s)` }])
  if (!r.items.length) return { clase: 'lista', texto: sinResultados(p, r.total, uso) }
  return { clase: 'lista', texto: listadoSic(p, r, uso) }
}
