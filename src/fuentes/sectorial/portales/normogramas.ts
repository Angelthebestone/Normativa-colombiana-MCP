import { primerAnio } from '../../../nucleo/fecha.ts'
import { buscarAvance, leerActo } from '../../../nucleo/documento/lectura.ts'
import { filtrarPorTipo, normalizarNumero, normalizarTipo, presentarTipo } from '../../../nucleo/norma/identidad.ts'
import { ArgumentoInvalidoError } from '../../../nucleo/parse/errores.ts'
import { limpiarTermino, sinTildes } from '../../../nucleo/parse/texto.ts'
import { regulador, type Adaptador, type Metadatos, acto, actosDe, deListado, limpio } from '../adaptador.ts'

type Normograma = Metadatos & {
  readonly buscador: string
  readonly docs: string
  // El mismo documento en otro host oficial, cuando el publicado en el listado no lo entrega.
  readonly leerComo?: (url: string) => string
}

const SINGULAR_AVANCE: Readonly<Record<string, string>> = {
  resoluciones: 'Resolución',
  decretos: 'Decreto',
  leyes: 'Ley',
  circulares: 'Circular',
  conceptos: 'Concepto',
  acuerdos: 'Acuerdo',
  directivas: 'Directiva',
  actos: 'Acto',
  oficios: 'Oficio',
  ordenes: 'Orden',
}

function tipoAvance(tipo: string, nombre: string): string {
  const crudo = tipo.trim()
  if (/autos y sentencias/i.test(crudo)) {
    if (/^auto\b/i.test(nombre)) return 'Auto'
    if (/^sentencia\b/i.test(nombre)) return 'Sentencia'
    return 'Providencia'
  }
  return SINGULAR_AVANCE[crudo.toLowerCase()] ?? (crudo || 'Sin clasificar')
}

// Avance Jurídico recorta los epígrafes a 128 caracteres sin añadir elipsis.
const epigrafeAvance = (crudo: string): string =>
  crudo.length >= 120 && !/[.!?…”"»)\]]$/.test(crudo) ? `${crudo}…` : crudo

// En el documento el rótulo y la entidad van en mayúsculas, cada uno en su renglón; las notas de vigencia, no.
const ROTULO_DEL_ACTO = /^(RESOLUCI[ÓO]N|DECRETO(?: LEY)?|CIRCULAR(?: [A-ZÁÉÍÓÚ]+){0,2}|LEY|ACUERDO|CONCEPTO|OFICIO|DIRECTIVA)\s+(?:N[Oo]?\.?\s*)?(\d[\d.-]*[A-Z]?)\s+DE\s+(\d{4})\b/
const ENTIDAD_DEL_ACTO = /^(?:EL |LA )?(?:MINISTERIO|SUPERINTENDENCIA|COMISI[ÓO]N|INSTITUTO|PRESIDENCIA|PRESIDENTE|DEPARTAMENTO|AGENCIA|UNIDAD|CONGRESO|CONSEJO|DIRECCI[ÓO]N)\b[^a-záéíóúñ]{0,120}$/
const NOMBRE_DE_FICHERO = /\/([a-z]+)(?:_[a-z_]+?)?_(\d+)_(\d{4})\.html?$/i
const SENTENCIA = /^Sentencia\s+(?:No\.?\s*)?((?:C|T|SU|A)-\s?\d+\/\d{2,4})$/i
const RENGLONES_DEL_ENCABEZADO = 30

/** El título con el tipo y la entidad del propio documento o de su nombre; lo que no consta no se adivina. */
function tituloDelActo(texto: string, url: string, normograma: string): string {
  const renglones = texto.split('\n', RENGLONES_DEL_ENCABEZADO).map((r) => r.trim())
  const [, tipo, numero, anio] = renglones.map((r) => ROTULO_DEL_ACTO.exec(r)).find((m) => m !== null) ?? NOMBRE_DE_FICHERO.exec(url) ?? []
  const entidad = renglones.find((r) => ENTIDAD_DEL_ACTO.test(r))?.replace(/^(?:EL |LA )|[,.:]+$/g, '')
  const sentencia = renglones.map((r) => SENTENCIA.exec(r)?.[1]).find((s) => s !== undefined)
  const acto = sentencia ? `Sentencia ${sentencia}` : tipo ? `${presentarTipo(normalizarTipo(tipo))} ${normalizarNumero(numero!)} de ${anio}` : 'Documento'
  return entidad ? `${acto} — ${entidad} (normograma de ${normograma})` : `${acto}, publicado en el normograma de ${normograma}`
}

/** Un normograma de Avance Jurídico: un mismo buscador JSON con los documentos en el dominio de cada entidad. */
const normograma = (f: Normograma): Adaptador =>
  regulador({
    ...f,
    async buscar({ texto = '', anio, tipo, limite }) {
      const palabras = sinTildes(limpiarTermino(texto))
      const consulta = [palabras, anio && `(year contains (${anio}~~${anio}))`].filter(Boolean).join(' AND ')
      if (!consulta) throw new ArgumentoInvalidoError(`${f.nombre} no permite listar sin filtro: indica palabras, numero o anio para consultar su normograma.`)
      const hallados = await buscarAvance({ buscador: f.buscador, quien: f.nombre }, consulta)
      const actos = hallados.map((h) =>
        acto({
          tipo: tipoAvance(h.tipo, h.nombre),
          numero: h.numero,
          anio: h.year,
          emisor: h.entidad || `vía normograma de ${f.nombre}`,
          epigrafe: epigrafeAvance(h.epigrafe || h.nombre),
          url: h.link ? new URL(h.link, f.docs).toString() : f.portal,
        }),
      )
      const items = filtrarPorTipo(actos, tipo)
      return { items: items.slice(0, limite), total: items.length }
    },
    async leer(url) {
      const pedida = f.leerComo?.(url) ?? url
      const dominios = f.dominiosDocumento ?? [new URL(f.docs).origin]
      const lectura = await leerActo({ nombre: f.nombre, dominios }, pedida)
      return { ...lectura, titulo: tituloDelActo(lectura.texto, pedida, f.nombre) }
    },
  })

export const invima = normograma({
  id: 'invima',
  nombre: 'INVIMA',
  cobertura: 'Salud — vigilancia sanitaria de medicamentos, alimentos y dispositivos médicos; tipos: Ley, Decreto, Resolución, Concepto, Sentencia.',
  advertencia: 'Esta fuente NO es solo lo que emite el INVIMA: es la compilación jurídica completa del sector salud que el buscador de su normograma indexa (leyes, decretos y resoluciones del Ministerio de Salud, conceptos, jurisprudencia de las altas cortes, y las actas de las salas especializadas del propio INVIMA). El campo "tipo" de cada resultado dice de qué se trata; no asumas que todo es un acto del INVIMA. Los documentos son PDF o páginas HTML: el texto de las páginas HTML se lee con norma. El buscador solo da el AÑO de cada acto, no el día ni el mes — para la fecha completa hay que abrir la ficha. No publica vigencia.',
  portal: 'https://normograma.invima.gov.co/compilacion/herramientas_busqueda.html',
  buscador: 'prueba-invima',
  docs: 'https://normograma.invima.gov.co/compilacion/docs/',
})

export const mineducacion = normograma({
  id: 'mineducacion',
  nombre: 'Ministerio de Educación Nacional',
  cobertura: 'Educación: preescolar, básica, media y superior; tipos: Resoluciones, Circulares, Directivas, Conceptos.',
  advertencia: 'Esta fuente NO es solo lo que emite el Ministerio de Educación: es la compilación jurídica del sector educación que su normograma indexa (leyes, decretos de la Presidencia, resoluciones de otros ministerios, del ICETEX y del ICFES, acuerdos de universidades públicas, conceptos y jurisprudencia de las altas cortes). Los campos "tipo" y el epígrafe dicen de qué se trata; no asumas que todo es un acto del MEN. El buscador devuelve como mucho 10.000 resultados por consulta: afina el texto o el año si la consulta es amplia. Los documentos son páginas HTML: su texto se lee con norma. El buscador solo da el AÑO de cada acto, no el día ni el mes. No publica vigencia como dato.',
  portal: 'https://normograma.info/men/compilacion/index.html',
  buscador: 'prueba-men',
  docs: 'https://normograma.info/men/compilacion/compilacion/docs/',
})

// Medido el 2026-12-30: www.cancilleria.gov.co responde 403 con «Just a moment»; el mismo documento en cancilleria.gov.co (sin www) responde 200.
export const DOCS_CANCILLERIA = 'https://cancilleria.gov.co/normograma/compilacion/docs/'
export const comoCancilleria = (url: string): string => url.replace('://www.cancilleria.gov.co/', '://cancilleria.gov.co/')

export const cancilleria = normograma({
  id: 'cancilleria',
  nombre: 'Ministerio de Relaciones Exteriores',
  cobertura: 'relaciones exteriores, pasaportes, visas y asuntos consulares; tipos: Leyes, Decretos, Resoluciones, Circulares, Conceptos.',
  advertencia: 'Esta fuente NO es solo lo que emite la Cancillería: es la compilación jurídica del sector de relaciones exteriores que su normograma indexa (leyes y decretos de la Presidencia, resoluciones y actos de otras entidades del sector). El campo "tipo" dice de qué se trata; no asumas que todo es un acto de la Cancillería. El buscador solo da el AÑO de cada acto, no el día ni el mes. No publica vigencia.',
  portal: 'https://cancilleria.gov.co/normograma/compilacion/herramientas_busqueda.html',
  buscador: 'prueba-mre',
  docs: DOCS_CANCILLERIA,
  dominiosDocumento: ['https://cancilleria.gov.co', 'https://www.cancilleria.gov.co'],
  leerComo: comoCancilleria,
})

export const mintic = normograma({
  id: 'mintic',
  nombre: 'Ministerio de Tecnologías de la Información y las Comunicaciones',
  cobertura: 'TIC: telecomunicaciones, espectro, gobierno digital y servicios postales; tipos: Leyes, Decretos, Resoluciones, Circulares, Conceptos.',
  advertencia: 'Esta fuente NO es solo lo que emite el MinTIC: es la compilación jurídica del sector que su normograma indexa (leyes y decretos de la Presidencia, resoluciones y conceptos de otras entidades del sector, y actos de la DIAN). Medido el 2026-12-04: la búsqueda «resolucion» devuelve, entre otros, la Resolución 227 de 2025 de la DIAN. El campo "tipo" dice de qué se trata; no asumas que todo es un acto del MinTIC. Una búsqueda amplia descarga varios MB y tarda decenas de segundos (medido el 2026-12-04: «resolucion», 3,8 MB y 16 s): acota con texto o año y usa limite. Los documentos son páginas HTML: su texto se lee con norma. El buscador solo da el AÑO de cada acto, no el día ni el mes. No publica vigencia.',
  portal: 'https://normograma.mintic.gov.co/mintic/compilacion/herramientas_busqueda.html',
  buscador: 'prueba-mintic',
  docs: 'https://normograma.mintic.gov.co/mintic/compilacion/docs/',
})

export const supersalud = normograma({
  id: 'supersalud',
  nombre: 'Superintendencia Nacional de Salud',
  cobertura: 'Salud: aseguramiento, prestación de servicios y protección al usuario; tipos: Ley, Decreto, Resolución, Circular, Concepto.',
  advertencia: 'Esta fuente NO es solo lo que emite la Supersalud: es la compilación jurídica del sector salud que el normograma de la entidad indexa (leyes, decretos y resoluciones del Ministerio de Salud, conceptos y jurisprudencia de las altas cortes), con varias entidades en el campo "entidad" de cada resultado. El campo "tipo" dice de qué se trata; no asumas que todo es un acto de la Supersalud. Los documentos son PDF o páginas HTML: el texto de las páginas HTML se lee con norma. El buscador solo da el AÑO de cada acto, no el día ni el mes. No publica vigencia.',
  portal: 'https://normograma.supersalud.gov.co/compilacion/herramientas_busqueda.html',
  buscador: 'prueba-sns',
  docs: 'https://normograma.supersalud.gov.co/compilacion/docs/',
})

const SIJ = 'https://normograma.superservicios.gov.co/sij/'

export const superservicios = deListado({
  id: 'superservicios',
  nombre: 'Superintendencia de Servicios Públicos Domiciliarios',
  cobertura: 'Consulta las 676 Posiciones y Conceptos Jurídicos Internos publicados en el Sistema de Información Jurídica (SIJ) de la Superservicios en PDF.',
  limitaciones: 'El portal principal www.superservicios.gov.co bloquea peticiones automáticas con Incapsula WAF y el compilado externo de conceptos unificados en normograma.info responde HTTP 500 (medido el 2026-12-15), por lo que esta fuente solo consulta los memorandos/posiciones en PDF alojados en normograma.superservicios.gov.co/sij/. Algunos PDF son escaneados (se entregan como imágenes) y la vigencia declarada en el epígrafe es literal del portal.',
  portal: 'https://normograma.superservicios.gov.co/',
  paginas: () => [{ url: `${SIJ}posiciones_listado_sij.html` }],
  extraer: (p) =>
    actosDe(p, {
      filas: '.contenedor-documento',
      base: SIJ,
      falta: 'el SIJ de Superservicios ya no trae tarjetas .contenedor-documento en posiciones_listado_sij.html',
      ninguna: 'las tarjetas del SIJ de Superservicios ya no contienen enlaces onclick legibles',
      enlace: (f) => /'([^']+\.(?:pdf|html?))'/i.exec(f.attr('onclick') ?? '')?.[1],
      repetidos: true,
      leer(f) {
        const titulo = limpio(f.find('.id-documento'))
        if (!titulo) return null
        const m = /^([A-Za-zÁÉÍÓÚáéíóúñÑ]+)\s+(\d[\d-]*)\s+de\s+(\d{4})/i.exec(titulo)
        return { tipo: m?.[1] ?? 'Concepto', numero: m?.[2], anio: m?.[3] ?? primerAnio(titulo), epigrafe: [titulo, limpio(f.find('.epigrafe-documento'))].filter(Boolean).join(' — ') }
      },
    }),
})
