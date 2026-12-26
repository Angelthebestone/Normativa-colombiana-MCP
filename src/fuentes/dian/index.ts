import { HORA_MS, Memoria } from '../../nucleo/cache/memoria.ts'
import { buscarAvance, type DocumentoAvance } from '../../nucleo/documento/buscador_avance.ts'
import { leerDocumentoAvance } from '../../nucleo/documento/lectura.ts'
import { pedirOk } from '../../nucleo/http/index.ts'
import type { ConsultaNorma } from '../../nucleo/norma/consulta.ts'
import { hallazgoDe, refDe, type Busqueda, type FuenteNorma, type Lectura } from '../../nucleo/norma/fuente.ts'
import { esDeLaConsulta, normalizarNumero, normalizarTipo, tipoCompatible } from '../../nucleo/norma/identidad.ts'
import { ArgumentoInvalidoError, CanarioError } from '../../nucleo/parse/errores.ts'
import { cargar, textoDe } from '../../nucleo/parse/limpieza.ts'
import { sinTildes } from '../../nucleo/parse/texto.ts'

const DOCS = 'https://normograma.dian.gov.co/dian/compilacion/docs'

// El buscador entrega todo en cada consulta: la lista se guarda entera y se sirve vencida si la red cae.
const listas = new Memoria<{ readonly documentos: ReadonlyArray<DocumentoAvance>; readonly vence: number }>({ entradas: 6 })

const urlDe = (link: string): string => `${DOCS}/${link.replace(/^\/+/, '')}`

async function consultar(texto: string): Promise<ReadonlyArray<DocumentoAvance>> {
  const rechazo = (s: number): Error => new CanarioError(`el buscador de la DIAN respondió ${s}`)
  const items = await buscarAvance({ buscador: 'prueba-dian', quien: 'la DIAN', plazo: 90_000, rechazo }, texto)
  if (items[0] && !(items[0].nombre && items[0].link)) throw new CanarioError('los resultados de la DIAN ya no traen nombre y link')
  return items
}

async function documentosDe(texto: string): Promise<{ documentos: ReadonlyArray<DocumentoAvance>; vencida?: true }> {
  if (!texto) throw new ArgumentoInvalidoError('La DIAN no permite listar sin palabras: indica palabras o numero para consultar su normograma.')
  const clave = texto.toLowerCase()
  const guardada = listas.obtener(clave)
  if (guardada && Date.now() < guardada.vence) return guardada
  try {
    return listas.poner(clave, { documentos: await consultar(texto), vence: Date.now() + HORA_MS / 2 })
  } catch (e) {
    if (guardada) return { documentos: guardada.documentos, vencida: true }
    throw e
  }
}

const porIdentificacion = (numero: string, anio = ''): string =>
  `(nombre contains (${[...normalizarNumero(numero).split('-'), anio].filter(Boolean).join(' AND ')}))`

async function buscar(c: ConsultaNorma, limite: number): Promise<Busqueda> {
  const texto = c.palabras ?? (c.numero ? porIdentificacion(c.numero, c.anio) : '')
  const { documentos, vencida } = await documentosDe(sinTildes(texto).trim())
  // La DIAN rotula «Concepto» lo que su enlace y sus notas llaman «oficio»: vale cualquiera de los dos.
  const porEnlace = (link: string): boolean => c.tipo !== undefined && tipoCompatible(c.tipo, link.split('_')[0] ?? '')
  const hallazgos = documentos
    .filter((d) => !c.tipo || tipoCompatible(c.tipo, d.tipo) || porEnlace(d.link))
    .map((d) => {
      const h = hallazgoDe({ fuente: 'dian', link: d.link }, { titulo: d.nombre, resumen: d.epigrafe, url: urlDe(d.link), emisor: d.entidad })
      return h.identidad && c.tipo && porEnlace(d.link) ? { ...h, identidad: { ...h.identidad, tipo: normalizarTipo(c.tipo) } } : h
    })
    .filter((h) => !c.numero || esDeLaConsulta(h, c))
  return {
    hallazgos: hallazgos.slice(0, limite),
    cobertura: 'El normograma de la DIAN cubre lo tributario, aduanero y cambiario.',
    nota: vencida && 'La red cayó: se sirvió la búsqueda anterior, ya vencida.',
  }
}

function tituloDe(link: string): string {
  const m = /^([a-z_]+?)(?:_dian)?_(\d+)_(\d{4})\.html?$/i.exec(link)
  if (!m) return link
  const tipo = m[1]!.replace(/_/g, ' ')
  return `${tipo.charAt(0).toUpperCase()}${tipo.slice(1)} ${normalizarNumero(m[2]!)} de ${m[3]!} (DIAN)`
}

async function leer(link: string): Promise<Lectura> {
  const url = urlDe(link)
  const { cuerpo } = await pedirOk('El normograma de la DIAN', url, { plazo: 90_000 })
  const doc = (await leerDocumentoAvance(url, cuerpo)) ?? { texto: textoDe(cargar(cuerpo).find('body')), ficha: [] }
  return { ...doc, titulo: tituloDe(link), url }
}

export const DIAN: FuenteNorma = { clave: 'dian', nombre: 'Normograma de la DIAN', buscar, leer: (ref) => leer(refDe(ref, 'dian').link) }
