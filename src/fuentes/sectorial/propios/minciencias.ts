import { CanarioError } from '../../../nucleo/parse/errores.ts'
import { filtrarPorTipo } from '../../../nucleo/norma/identidad.ts'
import { pedirJson } from '../../../nucleo/http/index.ts'
import { colapsarEspacios } from '../../../nucleo/parse/texto.ts'
import { regulador, type ActoSectorial, type OpcionesSectorial, type ResultadoSectorial } from '../adaptador.ts'
import { enPaginas, fusionar, porAnio, porAnioDesc, recorteDe } from '../listado.ts'

const API = 'https://buscador.minciencias.gov.co:4000/search/'
const MINCIENCIAS = 'https://minciencias.gov.co'
// Medido el 2026-12-04: el índice entero son 782 documentos; 1.000 los trae en una respuesta (476 KB, 1,1 s).
const TOPE_FILAS = 1000
const SIN_TEXTO = '*'

type Documento = {
  readonly documentacion: string
  readonly tema: string
  readonly url: string
  readonly tipo_norma: string
  readonly anio: string
}

type Lote = { readonly total: number; readonly documentos: Documento[]; readonly omitidos: number }

const objeto = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)

const textoOpcional = (o: Record<string, unknown>, nombre: string): string =>
  typeof o[nombre] === 'string' ? o[nombre].trim() : ''

function documentoDe(x: unknown): Documento | null {
  if (!objeto(x) || !objeto(x['_source'])) {
    throw new CanarioError('una coincidencia del buscador de Minciencias no trae _source')
  }
  const fuente = x['_source']
  const url = textoOpcional(fuente, 'url')
  // Medido el 2026-12-04: hay filas sin url y filas con documentacion vacía; ninguna es un cambio de plantilla.
  // Las que no traen url https no se pueden leer ni enlazar y se omiten (se informa en la nota).
  if (!url.startsWith('https://')) return null
  const documentacion = textoOpcional(fuente, 'documentacion')
  const anioCrudo = textoOpcional(fuente, 'anio')
  const anio = /^\d{4}$/.test(anioCrudo) ? anioCrudo : (/\b((?:19|20)\d{2})\b/.exec(documentacion)?.[1] ?? '')
  return {
    documentacion,
    tema: textoOpcional(fuente, 'tema'),
    url,
    tipo_norma: textoOpcional(fuente, 'tipo_norma') || 'Sin clasificar',
    anio,
  }
}

function loteDe(cuerpo: unknown): Lote {
  if (!objeto(cuerpo) || !objeto(cuerpo['result']) || !objeto(cuerpo['result']['hits'])) {
    throw new CanarioError('la respuesta del buscador de Minciencias no trae result.hits')
  }
  const hits = cuerpo['result']['hits']
  const total = objeto(hits['total']) ? hits['total']['value'] : undefined
  const lista = hits['hits']
  if (typeof total !== 'number' || !Array.isArray(lista)) {
    throw new CanarioError('la respuesta del buscador de Minciencias no trae result.hits.total.value ni result.hits.hits')
  }
  const documentos = lista.map(documentoDe).filter((d): d is Documento => d !== null)
  return { total, documentos, omitidos: lista.length - documentos.length }
}

// «Resolución N° 0242 de 2020», «Circular 14 de 2014»: el número va antes del año.
const NUMERO_CON_N = /\bN(?:[°º]|o\.?)?\s*([\d.]{1,8})\b/i
const NUMERO_ANTES_DE = /\b([\d.]{1,8})\s+de\s+(?:19|20)\d{2}\b/

const numeroDe = (documentacion: string): string => {
  const crudo = NUMERO_CON_N.exec(documentacion)?.[1] ?? NUMERO_ANTES_DE.exec(documentacion)?.[1] ?? ''
  return crudo.replace(/[^\d-]/g, '')
}

// El campo "tema" llega con entidades HTML (`&nbsp;`), no con etiquetas.
const textoPlano = (s: string): string =>
  colapsarEspacios(
    s
      .replace(/<[^>]+>/g, '')
      .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&apos;/gi, "'")
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>'),
  )

function anioDe(opts: OpcionesSectorial): number | undefined {
  const anio = opts.anio?.trim()
  if (!anio) return undefined
  if (!/^\d{4}$/.test(anio)) throw new Error(`Año inválido: "${opts.anio}". Usa cuatro dígitos, p.ej. "2024".`)
  return Number(anio)
}

async function buscar(opts: OpcionesSectorial): Promise<ResultadoSectorial> {
  const anio = anioDe(opts)
  const texto = opts.texto?.trim()
  const { total, documentos, omitidos } = loteDe(
    await pedirJson<unknown>(
      API,
      {
        page: 0,
        rowsPerPage: TOPE_FILAS,
        query: texto || SIN_TEXTO,
        field: 'all',
        filter: anio === undefined ? {} : { anio: [anio] },
      },
      60_000,
    ),
  )

  const actos: ActoSectorial[] = documentos.map((d) => ({
    tipo: d.tipo_norma,
    numero: numeroDe(d.documentacion),
    anio: d.anio,
    fecha: d.anio,
    epigrafe: textoPlano(d.tema) || textoPlano(d.documentacion) || 'Sin epígrafe',
    url: d.url,
  }))
  const delTipo = filtrarPorTipo(porAnio(actos, opts.anio), opts.tipo)
  const { items: unicos, fusionadas } = fusionar(delTipo)
  const ordenados = texto ? unicos : porAnioDesc(unicos)
  const notas = [
    !texto ? 'Sin texto se consulta «*» y se ordena por año en local: el buscador no ordena por fecha.' : '',
    opts.tipo ? 'El buscador no filtra por tipo de norma: se filtró en local sobre todas las coincidencias.' : '',
    fusionadas > 0 ? `${fusionadas} duplicado(s) fusionado(s) (el índice repite el mismo documento).` : '',
    omitidos > 0 ? `Se omitieron ${omitidos} coincidencia(s) del portal sin enlace https.` : '',
    total > TOPE_FILAS ? `El portal declara ${total} coincidencias; solo se leyeron las primeras ${TOPE_FILAS}.` : '',
  ].filter(Boolean)

  return {
    items: enPaginas(ordenados, recorteDe(opts)),
    total: ordenados.length,
    url: API,
    ...(notas.length ? { nota: notas.join(' ') } : {}),
  }
}

export default regulador({
  id: 'minciencias',
  nombre: 'Ministerio de Ciencia, Tecnología e Innovación',
  sector: 'ciencia, tecnología e innovación',
  portal: 'https://buscador.minciencias.gov.co/',
  dominiosDocumento: [MINCIENCIAS],
  tiposDocumento: ['Ley', 'Decreto', 'Resolución', 'Circular', 'Acuerdo', 'Acta'],
  advertencia:
    'Solo cubre lo que el buscador del Ministerio indexa: normas internas y generales de Minciencias y de ' +
    'Colciencias, no todo el sector de ciencia y tecnología. El tipo y el año son los que declara el portal, y ' +
    'medido el 2026-12-04 no siempre coinciden con el documento (un «Decreto 2878 de 2001» venía rotulado ' +
    '«Acta»): el número se extrae de «documentacion» y conviene abrir el PDF antes de citar. Sin texto se ' +
    'consulta «*» y se ordena por año en local, porque el buscador no ordena por fecha. Los documentos son PDF ' +
    'y se leen con leer_norma. El portal solo da el AÑO, no el día ni el mes. No publica vigencia.',
  buscar,
})
